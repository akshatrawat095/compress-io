use std::path::Path;
use std::process::Command as StdCommand;
use std::sync::atomic::{AtomicBool, Ordering};

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::ffmpeg_runtime;
use crate::probe::parse_ffmpeg_duration;

static STOP_REQUESTED: AtomicBool = AtomicBool::new(false);

pub(crate) fn mark_stop_requested() {
    STOP_REQUESTED.store(true, Ordering::SeqCst);
}

pub(crate) fn clear_stop_requested() {
    STOP_REQUESTED.store(false, Ordering::SeqCst);
}

pub(crate) fn is_stop_requested() -> bool {
    STOP_REQUESTED.load(Ordering::SeqCst)
}

/// Allowed FFmpeg protocols (local files, in-memory pipes, and inline data only).
pub(crate) const SAFE_PROTOCOLS: &str = "file,crypto,data,pipe";

#[derive(Clone, Serialize)]
pub(crate) struct FfmpegTelemetry {
    pub job_id: String,
    pub current_secs: f64,
    pub total_secs: f64,
    pub speed: f64,
    pub fps: f64,
    pub pass: u8,
    pub total_passes: u8,
    pub overall_percent: f64,
    pub finalizing: bool,
}

pub(crate) struct FfmpegRunOptions<'a> {
    pub pass: u8,
    pub total_passes: u8,
    pub known_duration: Option<f64>,
    pub work_dir: Option<&'a Path>,
    pub perf_mode: &'a str,
    pub job_id: &'a str,
    pub error_prefix: &'a str,
}

/// Computes `(worker_threads, frame_threads)` bounded to avoid cache thrashing on high-core CPUs.
pub(crate) fn get_cpu_threads_for_mode(perf_mode: &str, is_4k: bool) -> (usize, usize) {
    let cores = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(4);

    match perf_mode {
        "eco" => ((cores / 4).clamp(1, 4), 1),
        "turbo" => {
            let workers = cores.saturating_sub(1).clamp(1, 12);
            let frames = if is_4k { 2.min(workers) } else { 3.min(workers) };
            (workers, frames)
        }
        _ => {
            let workers = match cores {
                0..=2 => 1,
                3..=4 => 3,
                5..=8 => cores - 2,
                9..=16 => (cores / 2).max(6),
                _ => (cores / 2).min(12),
            };
            let frames = if is_4k || workers < 8 { 2.min(workers) } else { 3 };
            (workers, frames)
        }
    }
}

/// Lowers child CPU and I/O priority (including Windows EcoQoS routing in `eco` mode).
pub(crate) fn apply_process_profile(pid: u32, perf_mode: &str) {
    #[cfg(target_os = "windows")]
    {
        #[repr(C)]
        struct ProcessPowerThrottlingState {
            version: u32,
            control_mask: u32,
            state_mask: u32,
        }

        const PROCESS_SET_INFORMATION: u32 = 0x0200;
        const BELOW_NORMAL_PRIORITY_CLASS: u32 = 0x00004000;
        const IDLE_PRIORITY_CLASS: u32 = 0x00000040;
        const PROCESS_POWER_THROTTLING: i32 = 4;
        const PROCESS_POWER_THROTTLING_CURRENT_VERSION: u32 = 1;
        const PROCESS_POWER_THROTTLING_EXECUTION_SPEED: u32 = 0x1;
        const PROCESS_IO_PRIORITY: i32 = 33;

        extern "system" {
            fn OpenProcess(
                dwDesiredAccess: u32,
                bInheritHandle: i32,
                dwProcessId: u32,
            ) -> *mut std::ffi::c_void;
            fn SetPriorityClass(hProcess: *mut std::ffi::c_void, dwPriorityClass: u32) -> i32;
            fn CloseHandle(hObject: *mut std::ffi::c_void) -> i32;
            fn GetModuleHandleA(lpModuleName: *const std::ffi::c_char) -> *mut std::ffi::c_void;
            fn GetProcAddress(
                hModule: *mut std::ffi::c_void,
                lpProcName: *const std::ffi::c_char,
            ) -> *mut std::ffi::c_void;
        }

        type SetProcessInformationFn = unsafe extern "system" fn(
            *mut std::ffi::c_void,
            i32,
            *const std::ffi::c_void,
            u32,
        ) -> i32;
        type NtSetInformationProcessFn = unsafe extern "system" fn(
            *mut std::ffi::c_void,
            i32,
            *const std::ffi::c_void,
            u32,
        ) -> i32;

        let priority_class = match perf_mode {
            "eco" => IDLE_PRIORITY_CLASS,
            _ => BELOW_NORMAL_PRIORITY_CLASS,
        };

        unsafe {
            let handle = OpenProcess(PROCESS_SET_INFORMATION, 0, pid);
            if handle.is_null() {
                return;
            }

            SetPriorityClass(handle, priority_class);

            let k32 = GetModuleHandleA(c"kernel32.dll".as_ptr());
            if !k32.is_null() {
                let proc_ptr = GetProcAddress(k32, c"SetProcessInformation".as_ptr());
                if !proc_ptr.is_null() {
                    let set_proc_info: SetProcessInformationFn = std::mem::transmute(proc_ptr);
                    let state = ProcessPowerThrottlingState {
                        version: PROCESS_POWER_THROTTLING_CURRENT_VERSION,
                        control_mask: PROCESS_POWER_THROTTLING_EXECUTION_SPEED,
                        state_mask: if perf_mode == "eco" {
                            PROCESS_POWER_THROTTLING_EXECUTION_SPEED
                        } else {
                            0
                        },
                    };
                    set_proc_info(
                        handle,
                        PROCESS_POWER_THROTTLING,
                        &state as *const _ as *const std::ffi::c_void,
                        std::mem::size_of::<ProcessPowerThrottlingState>() as u32,
                    );
                }
            }

            if perf_mode != "turbo" {
                let ntdll = GetModuleHandleA(c"ntdll.dll".as_ptr());
                if !ntdll.is_null() {
                    let nt_ptr = GetProcAddress(ntdll, c"NtSetInformationProcess".as_ptr());
                    if !nt_ptr.is_null() {
                        let nt_set_info: NtSetInformationProcessFn = std::mem::transmute(nt_ptr);
                        let io_prio: u32 = if perf_mode == "eco" { 0 } else { 1 };
                        nt_set_info(
                            handle,
                            PROCESS_IO_PRIORITY,
                            &io_prio as *const _ as *const std::ffi::c_void,
                            std::mem::size_of::<u32>() as u32,
                        );
                    }
                }
            }

            CloseHandle(handle);
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        let nice_val = match perf_mode {
            "eco" => "15",
            "turbo" => "5",
            _ => "10",
        };
        let pid_str = pid.to_string();
        let _ = StdCommand::new("renice")
            .args(["-n", nice_val, "-p", &pid_str])
            .output();
        #[cfg(target_os = "linux")]
        if perf_mode != "turbo" {
            let io_prio = if perf_mode == "eco" { "7" } else { "6" };
            let _ = StdCommand::new("ionice")
                .args(["-c", "2", "-n", io_prio, "-p", &pid_str])
                .output();
        }
    }
}

pub(crate) fn absolutize_path(p: &str) -> String {
    let path = Path::new(p);
    if path.is_absolute() {
        p.to_string()
    } else if let Ok(cwd) = std::env::current_dir() {
        cwd.join(path).to_string_lossy().to_string()
    } else {
        p.to_string()
    }
}

/// Terminates active FFmpeg child processes across platforms (used on user cancel and window close).
pub(crate) fn kill_active_ffmpeg() {
    mark_stop_requested();
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let _ = StdCommand::new("cmd")
            .args(["/C", "taskkill /F /T /IM ffmpeg*"])
            .creation_flags(0x08000000)
            .spawn();
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = StdCommand::new("pkill")
            .arg("-9")
            .arg("-f")
            .arg("ffmpeg")
            .spawn();
    }
}

/// Executes FFmpeg silently and returns whether it exited successfully (used during bitrate search).
pub(crate) async fn run_ffmpeg_step(
    ffmpeg_path: &Path,
    args: &[String],
    perf_mode: &str,
) -> Result<bool, String> {
    let mut cmd = ffmpeg_runtime::build_ffmpeg_tokio_command(ffmpeg_path, args, None);
    cmd.stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null());
    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    if let Some(pid) = child.id() {
        apply_process_profile(pid, perf_mode);
    }
    Ok(child.wait().await.map(|s| s.success()).unwrap_or(false))
}

/// Executes FFmpeg with OS scheduling profile applied and emits 250ms progress events.
pub(crate) async fn run_ffmpeg_with_telemetry(
    app: &AppHandle,
    args: Vec<String>,
    opts: FfmpegRunOptions<'_>,
) -> Result<(), String> {
    let mut full_args = vec![
        "-nostats".to_string(),
        "-stats_period".to_string(),
        "0.25".to_string(),
        "-progress".to_string(),
        "pipe:1".to_string(),
    ];
    full_args.extend(args);

    let ffmpeg_path = ffmpeg_runtime::resolve_ffmpeg_path(app).await?;
    let mut cmd = ffmpeg_runtime::build_ffmpeg_tokio_command(&ffmpeg_path, &full_args, opts.work_dir);
    cmd.stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped());

    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    if let Some(pid) = child.id() {
        apply_process_profile(pid, opts.perf_mode);
    }

    let (tx, mut rx) = tokio::sync::mpsc::channel::<(bool, Vec<u8>)>(128);
    if let Some(stdout) = child.stdout.take() {
        tokio::spawn(ffmpeg_runtime::stream_pipe_lines(stdout, tx.clone(), false));
    }
    if let Some(stderr) = child.stderr.take() {
        tokio::spawn(ffmpeg_runtime::stream_pipe_lines(stderr, tx.clone(), true));
    }
    drop(tx);

    let mut total_secs = opts.known_duration.unwrap_or(0.0);
    let mut last_current_secs = 0.0_f64;
    let mut block_time_secs: Option<f64> = None;
    let mut block_speed = 0.0_f64;
    let mut block_fps = 0.0_f64;
    let mut last_log_error = String::from("Unknown FFmpeg Error");

    while let Some((is_stderr, line_bytes)) = rx.recv().await {
        if is_stderr {
            let line = String::from_utf8_lossy(&line_bytes);
            let trimmed = line.trim();
            if !trimmed.is_empty() {
                last_log_error = trimmed.to_string();
            }
            if total_secs <= 0.0 {
                if let Some(d) = parse_ffmpeg_duration(&line) {
                    total_secs = d;
                }
            }
        } else {
            let text = String::from_utf8_lossy(&line_bytes);
            for raw in text.lines() {
                let s = raw.trim();
                if let Some(val) = s.strip_prefix("out_time_us=") {
                    if let Ok(us) = val.parse::<f64>() {
                        if us >= 0.0 {
                            block_time_secs = Some(us / 1_000_000.0);
                        }
                    }
                } else if let Some(val) = s.strip_prefix("speed=") {
                    if let Ok(sp) = val.trim_end_matches('x').trim().parse::<f64>() {
                        if sp >= 0.0 {
                            block_speed = sp;
                        }
                    }
                } else if let Some(val) = s.strip_prefix("fps=") {
                    if let Ok(f) = val.trim().parse::<f64>() {
                        if f >= 0.0 {
                            block_fps = f;
                        }
                    }
                } else if let Some(status) = s.strip_prefix("progress=") {
                    if total_secs > 0.0 {
                        let is_end = status == "end";
                        let current = if is_end {
                            block_time_secs.unwrap_or(total_secs)
                        } else {
                            block_time_secs.unwrap_or(last_current_secs)
                        }
                        .clamp(0.0, total_secs);
                        last_current_secs = current;

                        let ratio = (current / total_secs).clamp(0.0, 1.0);
                        let overall_percent = if opts.total_passes == 2 {
                            if opts.pass == 1 {
                                ratio * 45.0
                            } else {
                                45.0 + ratio * 55.0
                            }
                        } else {
                            ratio * 100.0
                        };

                        let _ = app.emit(
                            "ffmpeg-telemetry",
                            FfmpegTelemetry {
                                job_id: opts.job_id.to_string(),
                                current_secs: current,
                                total_secs,
                                speed: block_speed,
                                fps: block_fps,
                                pass: opts.pass,
                                total_passes: opts.total_passes,
                                overall_percent,
                                finalizing: is_end && opts.pass == opts.total_passes,
                            },
                        );
                    }
                    block_time_secs = None;
                }
            }
        }
    }

    let status = child.wait().await.map_err(|e| e.to_string())?;
    if !status.success() {
        if is_stop_requested() {
            return Err("Job cancelled by user".to_string());
        }
        let code = status.code().unwrap_or(-1);
        return Err(format!("{} (Code {}): {}", opts.error_prefix, code, last_log_error));
    }
    Ok(())
}
