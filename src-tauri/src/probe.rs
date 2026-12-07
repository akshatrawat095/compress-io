use std::collections::HashMap;
use std::path::Path;
use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, State};

use crate::ffmpeg_runtime;
use crate::process::SAFE_PROTOCOLS;

pub struct EncoderCache(pub Mutex<HashMap<String, bool>>);

#[derive(Clone, Serialize)]
pub struct HardwareCapabilities {
    pub tier: String,
    pub encoder: String,
    pub label: String,
    pub can_dual_engine: bool,
}

#[derive(Clone, Debug)]
pub(crate) struct MediaProbe {
    pub duration: f64,
    pub width: u32,
    pub height: u32,
    pub bitrate_kbps: f64,
    pub has_audio: bool,
}

/// Parses FFmpeg's `Duration: HH:MM:SS.xx` header into fractional seconds without panicking.
pub(crate) fn parse_ffmpeg_duration(text: &str) -> Option<f64> {
    let idx = text.find("Duration: ")?;
    let after = &text[idx + 10..];
    let end = after.find(',').unwrap_or_else(|| after.len().min(16));
    let duration_str = after[..end].trim();
    if duration_str.eq_ignore_ascii_case("N/A") {
        return None;
    }
    let parts: Vec<&str> = duration_str.split(':').collect();
    if parts.len() != 3 {
        return None;
    }
    let h: f64 = parts[0].trim().parse().ok()?;
    let m: f64 = parts[1].trim().parse().ok()?;
    let s: f64 = parts[2].trim().parse().ok()?;
    let total = h * 3600.0 + m * 60.0 + s;
    if total > 0.0 {
        Some(total)
    } else {
        None
    }
}

/// Extracts resolution, bitrate, duration, and audio presence from FFmpeg probe stderr.
pub(crate) fn parse_media_probe(stderr: &str) -> MediaProbe {
    let duration = parse_ffmpeg_duration(stderr).unwrap_or(0.0);
    let has_audio = stderr.contains("Audio:");

    let mut bitrate_kbps = 0.0;
    if let Some(br_idx) = stderr.find("bitrate: ") {
        let after = &stderr[br_idx + 9..];
        if let Some(unit_idx) = after.find(" kb/s") {
            bitrate_kbps = after[..unit_idx].trim().parse::<f64>().unwrap_or(0.0);
        }
    }

    let mut width = 0_u32;
    let mut height = 0_u32;
    for line in stderr.lines() {
        if line.contains("Video:") {
            for token in line.split([',', ' ']) {
                let t = token.trim();
                if let Some((w_str, h_str)) = t.split_once('x') {
                    if let (Ok(w), Ok(h)) = (w_str.parse::<u32>(), h_str.parse::<u32>()) {
                        if w >= 64 && h >= 64 {
                            width = w;
                            height = h;
                            break;
                        }
                    }
                }
            }
            if width > 0 {
                break;
            }
        }
    }

    MediaProbe {
        duration,
        width,
        height,
        bitrate_kbps,
        has_audio,
    }
}

pub(crate) async fn probe_media_internal(app: &AppHandle, input: &str) -> Result<MediaProbe, String> {
    let args = vec![
        "-protocol_whitelist".to_string(),
        SAFE_PROTOCOLS.to_string(),
        "-i".to_string(),
        input.to_string(),
    ];
    let output = ffmpeg_runtime::run_ffmpeg_output(app, &args).await?;
    let stderr = String::from_utf8_lossy(&output.stderr);
    Ok(parse_media_probe(&stderr))
}

/// Selects a quality preset from probed resolution/bitrate unless overridden explicitly.
pub(crate) fn select_auto_quality_profile(
    probe: &MediaProbe,
    explicit_quality: Option<&str>,
) -> &'static str {
    match explicit_quality {
        Some("high") => "high",
        Some("balanced") => "balanced",
        Some("compact") => "compact",
        _ => {
            let is_4k = probe.height >= 2160 || probe.width >= 3840;
            if probe.bitrate_kbps >= 12000.0 || (is_4k && probe.bitrate_kbps <= 0.0) {
                "high"
            } else {
                "balanced"
            }
        }
    }
}

async fn is_encoder_supported(
    app: &AppHandle,
    cache: &State<'_, EncoderCache>,
    encoder: &str,
) -> bool {
    {
        let cache_map = cache.0.lock().unwrap();
        if let Some(&supported) = cache_map.get(encoder) {
            return supported;
        }
    }

    if encoder == "hevc_vaapi" && !Path::new("/dev/dri/renderD128").exists() {
        let mut cache_map = cache.0.lock().unwrap();
        cache_map.insert(encoder.to_string(), false);
        return false;
    }

    let args: Vec<&str> = match encoder {
        "hevc_vaapi" => vec![
            "-vaapi_device",
            "/dev/dri/renderD128",
            "-f",
            "lavfi",
            "-i",
            "color=s=1280x720:d=0.1",
            "-vf",
            "format=nv12,hwupload",
            "-c:v",
            "hevc_vaapi",
            "-f",
            "null",
            "-",
        ],
        "hevc_videotoolbox" => vec![
            "-f",
            "lavfi",
            "-i",
            "color=s=1280x720:d=0.1",
            "-c:v",
            "hevc_videotoolbox",
            "-q:v",
            "58",
            "-f",
            "null",
            "-",
        ],
        _ => vec![
            "-f",
            "lavfi",
            "-i",
            "color=s=1280x720:d=0.1",
            "-c:v",
            encoder,
            "-f",
            "null",
            "-",
        ],
    };

    let str_args: Vec<String> = args.into_iter().map(str::to_string).collect();
    let supported = match ffmpeg_runtime::run_ffmpeg_output(app, &str_args).await {
        Ok(o) => o.status.success(),
        Err(e) => {
            eprintln!("Encoder probe failed for {}: {}", encoder, e);
            false
        }
    };

    let mut cache_map = cache.0.lock().unwrap();
    cache_map.insert(encoder.to_string(), supported);
    supported
}

pub(crate) async fn select_gpu_hevc_encoder(
    app: &AppHandle,
    cache: &State<'_, EncoderCache>,
) -> Option<&'static str> {
    if cfg!(target_os = "macos") {
        if is_encoder_supported(app, cache, "hevc_videotoolbox").await {
            return Some("hevc_videotoolbox");
        }
        return None;
    }

    if is_encoder_supported(app, cache, "hevc_nvenc").await {
        return Some("hevc_nvenc");
    }
    if is_encoder_supported(app, cache, "hevc_qsv").await {
        return Some("hevc_qsv");
    }
    if cfg!(target_os = "windows") && is_encoder_supported(app, cache, "hevc_amf").await {
        return Some("hevc_amf");
    }
    if cfg!(target_os = "linux") && is_encoder_supported(app, cache, "hevc_vaapi").await {
        return Some("hevc_vaapi");
    }
    None
}

#[tauri::command]
pub async fn detect_hardware_tier(
    app: AppHandle,
    cache: State<'_, EncoderCache>,
) -> Result<HardwareCapabilities, String> {
    if let Some(enc) = select_gpu_hevc_encoder(&app, &cache).await {
        let (tier, label, can_dual_engine) = match enc {
            "hevc_nvenc" => ("dgpu", "NVIDIA NVENC", true),
            "hevc_qsv" => ("igpu", "Intel QuickSync", false),
            "hevc_amf" => ("igpu", "AMD VCN", false),
            "hevc_videotoolbox" => ("igpu", "Apple VideoToolbox", false),
            "hevc_vaapi" => ("igpu", "Linux VAAPI", false),
            _ => ("cpu", "Tuned CPU", false),
        };
        return Ok(HardwareCapabilities {
            tier: tier.to_string(),
            encoder: enc.to_string(),
            label: label.to_string(),
            can_dual_engine,
        });
    }

    Ok(HardwareCapabilities {
        tier: "cpu".to_string(),
        encoder: "libx265".to_string(),
        label: "Tuned CPU".to_string(),
        can_dual_engine: false,
    })
}
