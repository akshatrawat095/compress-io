use std::path::{Path, PathBuf};

use serde::Deserialize;
use tauri::{AppHandle, Manager, State};

use crate::ffmpeg_runtime;
use crate::probe::{
    probe_media_internal, select_auto_quality_profile, select_gpu_hevc_encoder, EncoderCache,
    MediaProbe,
};
use crate::process::{
    absolutize_path, get_cpu_threads_for_mode, is_stop_requested, run_ffmpeg_step,
    run_ffmpeg_with_telemetry, FfmpegRunOptions, SAFE_PROTOCOLS,
};

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct VideoEncodeOptions {
    #[serde(default)]
    pub auto_gpu: bool,
    pub quality: Option<String>,
    pub perf_mode: Option<String>,
    pub job_id: Option<String>,
}

fn push_audio_and_container_flags(
    args: &mut Vec<String>,
    has_audio: bool,
    audio_codec: &str,
    audio_kbps: &str,
    is_faststart_mp4: bool,
) {
    if has_audio {
        args.extend([
            "-c:a".to_string(),
            audio_codec.to_string(),
            "-b:a".to_string(),
            audio_kbps.to_string(),
        ]);
    } else {
        args.push("-an".to_string());
    }
    if is_faststart_mp4 {
        args.extend(["-movflags".to_string(), "+faststart".to_string()]);
    }
}

fn build_target_pass_args(
    worker_threads: usize,
    frame_threads: usize,
    input: &str,
    encoder: &str,
    bitrate: &str,
    is_webm: bool,
    pass: u8,
) -> Vec<String> {
    let mut args = vec![
        "-y".to_string(),
        "-hwaccel".to_string(),
        "auto".to_string(),
        "-threads".to_string(),
        worker_threads.to_string(),
        "-protocol_whitelist".to_string(),
        SAFE_PROTOCOLS.to_string(),
        "-i".to_string(),
        input.to_string(),
        "-c:v".to_string(),
        encoder.to_string(),
        "-b:v".to_string(),
        bitrate.to_string(),
    ];

    if is_webm {
        args.extend([
            "-pass".to_string(),
            pass.to_string(),
            "-passlogfile".to_string(),
            "vp9_2pass".to_string(),
            "-row-mt".to_string(),
            "1".to_string(),
            "-cpu-used".to_string(),
            "4".to_string(),
        ]);
    } else {
        args.extend(["-preset".to_string(), "faster".to_string()]);
        if pass == 2 {
            args.extend([
                "-pix_fmt".to_string(),
                "yuv420p".to_string(),
                "-tag:v".to_string(),
                "hvc1".to_string(),
            ]);
        }
        args.extend([
            "-x265-params".to_string(),
            format!(
                "pass={}:stats=x265_2pass.log:no-sao=1:pools={}:frame-threads={}",
                pass, worker_threads, frame_threads
            ),
        ]);
    }

    args
}

fn build_image_quality_args(
    worker_threads: usize,
    input: &str,
    output: &str,
    width: &str,
    height: &str,
    q_val: f32,
) -> Vec<String> {
    let mut args = vec![
        "-threads".to_string(),
        worker_threads.to_string(),
        "-protocol_whitelist".to_string(),
        SAFE_PROTOCOLS.to_string(),
        "-i".to_string(),
        input.to_string(),
    ];
    if width != "0" && !width.is_empty() {
        let h = if height.is_empty() || height == "0" {
            "-1"
        } else {
            height
        };
        args.push("-vf".to_string());
        args.push(format!("scale={}:{}", width, h));
    }
    args.extend([
        "-q:v".to_string(),
        q_val.to_string(),
        "-y".to_string(),
        output.to_string(),
    ]);
    args
}

struct VideoEncodePlan<'a> {
    input: &'a str,
    output: &'a str,
    ext: &'a str,
    q_mode: &'a str,
    encoder: &'a str,
    probe: &'a MediaProbe,
    worker_threads: usize,
    frame_threads: usize,
    audio_kbps: &'a str,
    force_even_scale: bool,
}

fn build_video_encode_args(plan: &VideoEncodePlan<'_>) -> Vec<String> {
    let is_4k = plan.probe.height >= 2160 || plan.probe.width >= 3840;
    let (crf_val, nvenc_cq, qsv_q, amf_q, vt_q, vp9_crf) = match plan.q_mode {
        "high" if is_4k => ("21", "25", "22", "22", "62", "26"),
        "high" => ("19", "23", "20", "20", "68", "24"),
        "compact" => ("29", "33", "29", "29", "45", "36"),
        _ => ("24", "28", "24", "24", "58", "30"),
    };

    let needs_even_scale = plan.force_even_scale
        || !plan.probe.width.is_multiple_of(2)
        || !plan.probe.height.is_multiple_of(2);

    let mut selected_audio = "aac";
    let mut extra_args: Vec<String> = Vec::new();
    let mut pre_input_args = vec!["-hwaccel".to_string(), "auto".to_string()];

    match plan.ext {
        "mp4" | "mkv" | "mov" | "avi" | "flv" | "ts" | "m4v" | "wmv" => {
            let pix_fmt = if matches!(plan.encoder, "hevc_qsv" | "hevc_vaapi") {
                "nv12"
            } else {
                "yuv420p"
            };

            if plan.encoder == "hevc_vaapi" {
                pre_input_args = vec!["-vaapi_device".to_string(), "/dev/dri/renderD128".to_string()];
                let vf = if needs_even_scale {
                    "scale=trunc(iw/2)*2:trunc(ih/2)*2,format=nv12,hwupload"
                } else {
                    "format=nv12,hwupload"
                };
                extra_args.extend(
                    ["-vf", vf, "-qp", qsv_q, "-tag:v", "hvc1"]
                        .into_iter()
                        .map(str::to_string),
                );
            } else {
                if needs_even_scale {
                    extra_args.extend([
                        "-vf".to_string(),
                        "scale=trunc(iw/2)*2:trunc(ih/2)*2".to_string(),
                    ]);
                }
                extra_args.extend(
                    ["-pix_fmt", pix_fmt, "-tag:v", "hvc1"]
                        .into_iter()
                        .map(str::to_string),
                );
            }

            let low_bitrate_max_k = (plan.encoder != "libx265"
                && plan.q_mode != "high"
                && plan.probe.bitrate_kbps > 0.0
                && plan.probe.bitrate_kbps < 3500.0)
                .then(|| {
                    let factor = if plan.q_mode == "compact" { 0.75 } else { 0.90 };
                    (plan.probe.bitrate_kbps * factor).max(80.0).floor()
                });

            match plan.encoder {
                "hevc_nvenc" => {
                    let nv_preset = if plan.q_mode == "high" { "p5" } else { "p4" };
                    extra_args.extend(
                        [
                            "-preset",
                            nv_preset,
                            "-tune",
                            "hq",
                            "-rc",
                            "vbr",
                            "-cq",
                            nvenc_cq,
                            "-b:v",
                            "0",
                            "-spatial-aq",
                            "1",
                        ]
                        .into_iter()
                        .map(str::to_string),
                    );
                }
                "hevc_videotoolbox" => {
                    if let Some(max_k) = low_bitrate_max_k {
                        extra_args.extend([
                            "-b:v".to_string(),
                            format!("{}k", max_k),
                            "-maxrate".to_string(),
                            format!("{}k", max_k),
                        ]);
                    } else {
                        extra_args.extend(["-q:v".to_string(), vt_q.to_string()]);
                    }
                }
                "hevc_qsv" => {
                    let qsv_preset = if plan.q_mode == "high" { "medium" } else { "faster" };
                    extra_args.extend(
                        ["-preset", qsv_preset, "-global_quality", qsv_q]
                            .into_iter()
                            .map(str::to_string),
                    );
                    if plan.q_mode != "compact" {
                        extra_args.extend(["-look_ahead_depth".to_string(), "20".to_string()]);
                    }
                }
                "hevc_amf" => {
                    let amf_quality = if plan.q_mode == "compact" { "balanced" } else { "quality" };
                    extra_args.extend(
                        [
                            "-quality",
                            amf_quality,
                            "-rc",
                            "qvbr",
                            "-qvbr_quality_level",
                            amf_q,
                        ]
                        .into_iter()
                        .map(str::to_string),
                    );
                }
                "libx265" => {
                    let x265_preset = if plan.q_mode == "high" && !is_4k {
                        "fast"
                    } else {
                        "faster"
                    };
                    extra_args.extend([
                        "-preset".to_string(),
                        x265_preset.to_string(),
                        "-crf".to_string(),
                        crf_val.to_string(),
                        "-x265-params".to_string(),
                        format!(
                            "no-sao=1:pools={}:frame-threads={}",
                            plan.worker_threads, plan.frame_threads
                        ),
                    ]);
                }
                _ => {}
            }

            if plan.encoder != "hevc_videotoolbox" {
                if let Some(max_k) = low_bitrate_max_k {
                    extra_args.extend([
                        "-maxrate".to_string(),
                        format!("{}k", max_k),
                        "-bufsize".to_string(),
                        format!("{}k", max_k * 2.0),
                    ]);
                }
            }
        }
        "webm" => {
            selected_audio = "libopus";
            let cpu_used = if plan.q_mode == "high" { "2" } else { "4" };
            extra_args.extend(
                ["-b:v", "0", "-crf", vp9_crf, "-row-mt", "1", "-cpu-used", cpu_used]
                    .into_iter()
                    .map(str::to_string),
            );
        }
        "ogv" => {
            selected_audio = "libvorbis";
            let q_theora = match plan.q_mode {
                "high" => "8",
                "compact" => "4",
                _ => "6",
            };
            extra_args.extend(["-q:v".to_string(), q_theora.to_string()]);
        }
        _ => {}
    }

    let mut args = pre_input_args;
    args.extend([
        "-threads".to_string(),
        plan.worker_threads.to_string(),
        "-protocol_whitelist".to_string(),
        SAFE_PROTOCOLS.to_string(),
        "-i".to_string(),
        plan.input.to_string(),
        "-c:v".to_string(),
        plan.encoder.to_string(),
    ]);
    args.extend(extra_args);

    push_audio_and_container_flags(
        &mut args,
        plan.probe.has_audio,
        selected_audio,
        plan.audio_kbps,
        matches!(plan.ext, "mp4" | "mov" | "m4v"),
    );
    args.push("-y".to_string());
    args.push(plan.output.to_string());
    args
}

struct TwoPassTargetPlan<'a> {
    input: &'a str,
    output: &'a str,
    encoder: &'a str,
    bitrate: &'a str,
    audio_kbps: &'a str,
    duration: f64,
    has_audio: bool,
    is_webm: bool,
    is_faststart_mp4: bool,
    force_even_scale: bool,
    worker_threads: usize,
    frame_threads: usize,
    perf_mode: &'a str,
    job_id: &'a str,
}

async fn run_two_pass_video_target(
    app: &AppHandle,
    plan: &TwoPassTargetPlan<'_>,
) -> Result<(), String> {
    let ts = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_millis();
    let temp_pass_dir: PathBuf = app
        .path()
        .temp_dir()
        .map_err(|e| e.to_string())?
        .join(format!("compress_2pass_{}", ts));
    std::fs::create_dir_all(&temp_pass_dir).map_err(|e| e.to_string())?;

    let mut args1 = build_target_pass_args(
        plan.worker_threads,
        plan.frame_threads,
        plan.input,
        plan.encoder,
        plan.bitrate,
        plan.is_webm,
        1,
    );
    if plan.force_even_scale {
        args1.extend(["-vf".to_string(), "scale=trunc(iw/2)*2:trunc(ih/2)*2".to_string()]);
    }
    args1.extend(["-an".to_string(), "-f".to_string(), "null".to_string()]);
    #[cfg(target_os = "windows")]
    args1.push("NUL".to_string());
    #[cfg(not(target_os = "windows"))]
    args1.push("/dev/null".to_string());

    if let Err(e) = run_ffmpeg_with_telemetry(
        app,
        args1,
        FfmpegRunOptions {
            pass: 1,
            total_passes: 2,
            known_duration: Some(plan.duration),
            work_dir: Some(&temp_pass_dir),
            perf_mode: plan.perf_mode,
            job_id: plan.job_id,
            error_prefix: "Pass 1 failed",
        },
    )
    .await
    {
        let _ = std::fs::remove_dir_all(&temp_pass_dir);
        return Err(e);
    }

    let mut args2 = build_target_pass_args(
        plan.worker_threads,
        plan.frame_threads,
        plan.input,
        plan.encoder,
        plan.bitrate,
        plan.is_webm,
        2,
    );
    if plan.force_even_scale {
        args2.extend(["-vf".to_string(), "scale=trunc(iw/2)*2:trunc(ih/2)*2".to_string()]);
    }
    let audio_codec = if plan.is_webm { "libopus" } else { "aac" };
    push_audio_and_container_flags(
        &mut args2,
        plan.has_audio,
        audio_codec,
        plan.audio_kbps,
        plan.is_faststart_mp4,
    );
    args2.push(plan.output.to_string());

    let pass2_res = run_ffmpeg_with_telemetry(
        app,
        args2,
        FfmpegRunOptions {
            pass: 2,
            total_passes: 2,
            known_duration: Some(plan.duration),
            work_dir: Some(&temp_pass_dir),
            perf_mode: plan.perf_mode,
            job_id: plan.job_id,
            error_prefix: "Pass 2 failed",
        },
    )
    .await;
    let _ = std::fs::remove_dir_all(&temp_pass_dir);
    pass2_res
}

#[tauri::command]
pub async fn compress_video(
    app: AppHandle,
    cache: State<'_, EncoderCache>,
    input: String,
    output: String,
    options: Option<VideoEncodeOptions>,
) -> Result<(), String> {
    if !Path::new(&input).exists() {
        return Err("Input file not found".to_string());
    }

    let opts = options.unwrap_or_default();
    let p_mode = opts.perf_mode.as_deref().unwrap_or("balanced");
    let jid = opts.job_id.as_deref().unwrap_or("single");

    let probe = probe_media_internal(&app, &input).await.unwrap_or(MediaProbe {
        duration: 0.0,
        width: 0,
        height: 0,
        bitrate_kbps: 0.0,
        has_audio: true,
    });
    let q_mode = select_auto_quality_profile(&probe, opts.quality.as_deref());
    let is_4k = probe.height >= 2160 || probe.width >= 3840;
    let known_duration = (probe.duration > 0.0).then_some(probe.duration);

    let (worker_threads, frame_threads) = get_cpu_threads_for_mode(p_mode, is_4k);
    let ext = Path::new(&output)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();

    let base_audio_kbps = match q_mode {
        "high" => "192k",
        "compact" => "96k",
        _ => "128k",
    };
    let audio_kbps = if probe.bitrate_kbps > 0.0 && probe.bitrate_kbps < 1000.0 {
        "96k"
    } else {
        base_audio_kbps
    };

    if ext == "gif" {
        let gif_filter = match q_mode {
            "high" => "fps=24,scale='min(720,iw)':-1:flags=lanczos,split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer",
            "compact" => "fps=12,scale='min(360,iw)':-1:flags=lanczos,split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer",
            _ => "fps=15,scale='min(480,iw)':-1:flags=lanczos,split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer",
        };
        let args = vec![
            "-threads".to_string(),
            worker_threads.to_string(),
            "-protocol_whitelist".to_string(),
            SAFE_PROTOCOLS.to_string(),
            "-i".to_string(),
            input,
            "-filter_complex".to_string(),
            gif_filter.to_string(),
            "-y".to_string(),
            output,
        ];
        return run_ffmpeg_with_telemetry(
            &app,
            args,
            FfmpegRunOptions {
                pass: 1,
                total_passes: 1,
                known_duration,
                work_dir: None,
                perf_mode: p_mode,
                job_id: jid,
                error_prefix: "GIF Error",
            },
        )
        .await;
    }

    let is_hevc_container = matches!(
        ext.as_str(),
        "mp4" | "mkv" | "mov" | "avi" | "flv" | "ts" | "m4v" | "wmv"
    );
    let mut selected_encoder = match ext.as_str() {
        "webm" => "libvpx-vp9",
        "ogv" => "libtheora",
        _ => "libx265",
    };

    if is_hevc_container && opts.auto_gpu {
        if let Some(gpu_enc) = select_gpu_hevc_encoder(&app, &cache).await {
            selected_encoder = gpu_enc;
        }
    }

    let args = build_video_encode_args(&VideoEncodePlan {
        input: &input,
        output: &output,
        ext: &ext,
        q_mode,
        encoder: selected_encoder,
        probe: &probe,
        worker_threads,
        frame_threads,
        audio_kbps,
        force_even_scale: false,
    });

    let first_res = run_ffmpeg_with_telemetry(
        &app,
        args,
        FfmpegRunOptions {
            pass: 1,
            total_passes: 1,
            known_duration,
            work_dir: None,
            perf_mode: p_mode,
            job_id: jid,
            error_prefix: "Error",
        },
    )
    .await;

    if let Err(err) = first_res {
        if is_stop_requested() || !is_hevc_container {
            return Err(err);
        }
        // Fallback to CPU libx265 with even dimension padding if hardware encode or odd pixels fail.
        let fallback_args = build_video_encode_args(&VideoEncodePlan {
            input: &input,
            output: &output,
            ext: &ext,
            q_mode,
            encoder: "libx265",
            probe: &probe,
            worker_threads,
            frame_threads,
            audio_kbps,
            force_even_scale: true,
        });
        return run_ffmpeg_with_telemetry(
            &app,
            fallback_args,
            FfmpegRunOptions {
                pass: 1,
                total_passes: 1,
                known_duration,
                work_dir: None,
                perf_mode: p_mode,
                job_id: jid,
                error_prefix: "Error",
            },
        )
        .await;
    }

    Ok(())
}

#[tauri::command]
pub async fn compress_video_target_size(
    app: AppHandle,
    cache: State<'_, EncoderCache>,
    input: String,
    output: String,
    target_size_kb: f64,
    options: Option<VideoEncodeOptions>,
) -> Result<(), String> {
    let abs_input = absolutize_path(&input);
    let abs_output = absolutize_path(&output);
    if !Path::new(&abs_input).exists() {
        return Err("Input file not found".to_string());
    }

    let opts = options.unwrap_or_default();
    let p_mode = opts.perf_mode.as_deref().unwrap_or("balanced");
    let jid = opts.job_id.as_deref().unwrap_or("single");
    let probe = probe_media_internal(&app, &abs_input).await?;
    let duration = probe.duration;

    if duration <= 0.0 {
        return Err("Could not determine video duration".to_string());
    }

    let is_4k = probe.height >= 2160 || probe.width >= 3840;
    let total_kbps = (target_size_kb * 1024.0 * 8.0) / duration / 1000.0;
    let audio_bitrate_kbps = if !probe.has_audio {
        0.0
    } else if total_kbps < 350.0 {
        64.0
    } else if total_kbps < 700.0 {
        96.0
    } else {
        128.0
    };

    let target_video_bitrate_kbps = (total_kbps * 0.95) - audio_bitrate_kbps;
    if target_video_bitrate_kbps < 50.0 {
        return Err("Target size is too small for this video length".to_string());
    }

    let bitrate_str = format!("{}k", target_video_bitrate_kbps.floor());
    let ext = Path::new(&abs_output)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    let is_webm = ext == "webm";
    let is_faststart_mp4 = matches!(ext.as_str(), "mp4" | "mov" | "m4v");
    let (worker_threads, frame_threads) = get_cpu_threads_for_mode(p_mode, is_4k);

    let mut gpu_encoder: Option<&'static str> = None;
    if opts.auto_gpu && !is_webm {
        if let Some(gpu_enc) = select_gpu_hevc_encoder(&app, &cache).await {
            if gpu_enc != "hevc_vaapi" {
                gpu_encoder = Some(gpu_enc);
            }
        }
    }

    let audio_kbps_str = format!("{}k", audio_bitrate_kbps as u32);
    let cpu_encoder = if is_webm { "libvpx-vp9" } else { "libx265" };

    if let Some(selected_encoder) = gpu_encoder {
        let pix_fmt = if selected_encoder == "hevc_qsv" {
            "nv12"
        } else {
            "yuv420p"
        };
        let mut args = vec![
            "-y".to_string(),
            "-hwaccel".to_string(),
            "auto".to_string(),
            "-threads".to_string(),
            worker_threads.to_string(),
            "-protocol_whitelist".to_string(),
            SAFE_PROTOCOLS.to_string(),
            "-i".to_string(),
            abs_input.clone(),
            "-c:v".to_string(),
            selected_encoder.to_string(),
            "-pix_fmt".to_string(),
            pix_fmt.to_string(),
            "-tag:v".to_string(),
            "hvc1".to_string(),
            "-b:v".to_string(),
            bitrate_str.clone(),
            "-maxrate".to_string(),
            bitrate_str.clone(),
            "-bufsize".to_string(),
            format!("{}k", target_video_bitrate_kbps.floor() * 2.0),
        ];
        push_audio_and_container_flags(
            &mut args,
            probe.has_audio,
            "aac",
            &audio_kbps_str,
            is_faststart_mp4,
        );
        args.push(abs_output.clone());

        let gpu_res = run_ffmpeg_with_telemetry(
            &app,
            args,
            FfmpegRunOptions {
                pass: 1,
                total_passes: 1,
                known_duration: Some(duration),
                work_dir: None,
                perf_mode: p_mode,
                job_id: jid,
                error_prefix: "GPU encode failed",
            },
        )
        .await;

        if gpu_res.is_ok() || is_stop_requested() {
            return gpu_res;
        }
    }

    run_two_pass_video_target(
        &app,
        &TwoPassTargetPlan {
            input: &abs_input,
            output: &abs_output,
            encoder: cpu_encoder,
            bitrate: &bitrate_str,
            audio_kbps: &audio_kbps_str,
            duration,
            has_audio: probe.has_audio,
            is_webm,
            is_faststart_mp4,
            force_even_scale: !probe.width.is_multiple_of(2) || !probe.height.is_multiple_of(2),
            worker_threads,
            frame_threads,
            perf_mode: p_mode,
            job_id: jid,
        },
    )
    .await
}

#[tauri::command]
pub async fn compress_image(
    app: AppHandle,
    input: String,
    output: String,
    width: String,
    height: String,
    quality: Option<String>,
    perf_mode: Option<String>,
) -> Result<(), String> {
    if !Path::new(&input).exists() {
        return Err("Input file not found".to_string());
    }
    let q_mode = quality.as_deref().unwrap_or("balanced");
    let p_mode = perf_mode.as_deref().unwrap_or("balanced");
    let (worker_threads, _) = get_cpu_threads_for_mode(p_mode, false);

    let mut args = vec![
        "-threads".to_string(),
        worker_threads.to_string(),
        "-protocol_whitelist".to_string(),
        SAFE_PROTOCOLS.to_string(),
        "-i".to_string(),
        input,
    ];
    if width != "0" && !width.is_empty() {
        let h = if height.is_empty() || height == "0" {
            "-1"
        } else {
            &height
        };
        args.push("-vf".to_string());
        args.push(format!("scale={}:{}:flags=lanczos", width, h));
    }

    let ext = Path::new(&output)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    match ext.as_str() {
        "jpg" | "jpeg" => {
            let jpg_q = match q_mode {
                "high" => "2",
                "compact" => "8",
                _ => "4",
            };
            args.extend(
                ["-q:v", jpg_q, "-pix_fmt", "yuvj420p"]
                    .into_iter()
                    .map(str::to_string),
            );
        }
        "webp" => {
            let webp_q = match q_mode {
                "high" => "90",
                "compact" => "60",
                _ => "78",
            };
            args.extend(["-q:v".to_string(), webp_q.to_string()]);
        }
        "png" => {
            let png_lvl = if q_mode == "compact" { "9" } else { "6" };
            args.extend(["-compression_level".to_string(), png_lvl.to_string()]);
        }
        _ => {}
    }

    args.push("-y".to_string());
    args.push(output);
    run_ffmpeg_with_telemetry(
        &app,
        args,
        FfmpegRunOptions {
            pass: 1,
            total_passes: 1,
            known_duration: None,
            work_dir: None,
            perf_mode: p_mode,
            job_id: "img",
            error_prefix: "Image Error",
        },
    )
    .await
}

#[tauri::command]
pub async fn compress_image_target_size(
    app: AppHandle,
    input: String,
    output: String,
    target_size_kb: f64,
    width: String,
    height: String,
    perf_mode: Option<String>,
) -> Result<(), String> {
    if !Path::new(&input).exists() {
        return Err("Input file not found".to_string());
    }

    let ext = Path::new(&output)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    let is_jpg = ext == "jpg" || ext == "jpeg";
    let is_webp = ext == "webp";

    if !is_jpg && !is_webp {
        return Err(
            "Target size requires a lossy format like JPG or WebP. Please change output format."
                .to_string(),
        );
    }

    let p_mode = perf_mode.as_deref().unwrap_or("balanced");
    let (worker_threads, _) = get_cpu_threads_for_mode(p_mode, false);
    let mut min_q: f32 = if is_jpg { 2.0 } else { 1.0 };
    let mut max_q: f32 = if is_jpg { 31.0 } else { 100.0 };
    let target_bytes = (target_size_kb * 1024.0) as u64;

    let mut best_q = if is_jpg { max_q } else { min_q };
    let ffmpeg_path = ffmpeg_runtime::resolve_ffmpeg_path(&app).await?;
    let mut best_size_diff = u64::MAX;
    let mut last_encoded_q: Option<f32> = None;

    for _ in 0..8 {
        let mid_q = (min_q + max_q) / 2.0;
        let q_val = mid_q.floor();
        if last_encoded_q == Some(q_val) {
            break;
        }
        last_encoded_q = Some(q_val);

        let args = build_image_quality_args(worker_threads, &input, &output, &width, &height, q_val);
        if !run_ffmpeg_step(&ffmpeg_path, &args, p_mode).await? {
            continue;
        }

        let current_size = std::fs::metadata(&output).map(|m| m.len()).unwrap_or(0);
        let diff = current_size.abs_diff(target_bytes);

        if current_size <= target_bytes && diff < best_size_diff {
            best_q = mid_q;
            best_size_diff = diff;
            if diff <= target_bytes / 50 {
                return Ok(());
            }
        }

        if current_size > target_bytes {
            if is_jpg {
                min_q = mid_q;
            } else {
                max_q = mid_q;
            }
        } else if is_jpg {
            max_q = mid_q;
        } else {
            min_q = mid_q;
        }
    }

    let final_q = best_q.floor();
    if last_encoded_q != Some(final_q) {
        let args = build_image_quality_args(worker_threads, &input, &output, &width, &height, final_q);
        let _ = run_ffmpeg_step(&ffmpeg_path, &args, p_mode).await;
    }

    let final_size = std::fs::metadata(&output).map(|m| m.len()).unwrap_or(0);
    if final_size > target_bytes + (target_bytes / 10) {
        return Err(
            "Cannot compress to this target size without reducing dimensions further.".to_string(),
        );
    }

    Ok(())
}

#[tauri::command]
pub async fn compress_audio(
    app: AppHandle,
    input: String,
    output: String,
    quality: Option<String>,
    perf_mode: Option<String>,
    job_id: Option<String>,
) -> Result<(), String> {
    if !Path::new(&input).exists() {
        return Err("Input file not found".to_string());
    }
    let p_mode = perf_mode.as_deref().unwrap_or("balanced");
    let jid = job_id.as_deref().unwrap_or("single");
    let (worker_threads, _) = get_cpu_threads_for_mode(p_mode, false);

    let probe = probe_media_internal(&app, &input).await.unwrap_or(MediaProbe {
        duration: 0.0,
        width: 0,
        height: 0,
        bitrate_kbps: 0.0,
        has_audio: true,
    });
    let known_duration = (probe.duration > 0.0).then_some(probe.duration);
    let q_mode = match quality.as_deref() {
        Some(q @ ("high" | "balanced" | "compact")) => q,
        _ => {
            if probe.bitrate_kbps >= 256.0 {
                "high"
            } else if probe.bitrate_kbps > 0.0 && probe.bitrate_kbps <= 112.0 {
                "compact"
            } else {
                "balanced"
            }
        }
    };

    let ext = Path::new(&output)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    let mut args = vec![
        "-threads".to_string(),
        worker_threads.to_string(),
        "-protocol_whitelist".to_string(),
        SAFE_PROTOCOLS.to_string(),
        "-i".to_string(),
        input,
    ];

    let bitrate_k = match q_mode {
        "high" => "192k",
        "compact" => "96k",
        _ => "128k",
    };
    match ext.as_str() {
        "mp3" => {
            let mp3_q = match q_mode {
                "high" => "2",
                "compact" => "6",
                _ => "4",
            };
            args.extend([
                "-c:a".to_string(),
                "libmp3lame".to_string(),
                "-q:a".to_string(),
                mp3_q.to_string(),
            ]);
        }
        "aac" | "m4a" => {
            args.extend([
                "-c:a".to_string(),
                "aac".to_string(),
                "-b:a".to_string(),
                bitrate_k.to_string(),
            ]);
        }
        "ogg" | "opus" => {
            let opus_k = match q_mode {
                "high" => "160k",
                "compact" => "64k",
                _ => "96k",
            };
            args.extend([
                "-c:a".to_string(),
                "libopus".to_string(),
                "-b:a".to_string(),
                opus_k.to_string(),
            ]);
        }
        _ => {
            args.extend(["-b:a".to_string(), bitrate_k.to_string()]);
        }
    }

    args.push("-y".to_string());
    args.push(output);

    run_ffmpeg_with_telemetry(
        &app,
        args,
        FfmpegRunOptions {
            pass: 1,
            total_passes: 1,
            known_duration,
            work_dir: None,
            perf_mode: p_mode,
            job_id: jid,
            error_prefix: "Audio Error",
        },
    )
    .await
}
