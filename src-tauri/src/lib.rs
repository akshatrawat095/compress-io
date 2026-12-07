mod compress;
mod ffmpeg_runtime;
mod probe;
mod process;

use std::collections::HashMap;
use std::path::Path;
use std::sync::Mutex;

use tauri::{State, WindowEvent};

use probe::EncoderCache;
use process::{clear_stop_requested, kill_active_ffmpeg};

struct StartupFilesState(Mutex<Vec<String>>);

#[tauri::command]
fn take_startup_files(state: State<'_, StartupFilesState>) -> Vec<String> {
    let mut guard = state.0.lock().unwrap();
    std::mem::take(&mut *guard)
}

#[tauri::command]
fn clear_stop_flag() {
    clear_stop_requested();
}

#[tauri::command]
fn stop_job() {
    kill_active_ffmpeg();
}

#[tauri::command]
fn read_file_bytes(path: String) -> Result<Vec<u8>, String> {
    if path.contains("..") {
        return Err("Security Error: Path traversal detected".to_string());
    }
    if !Path::new(&path).is_absolute() {
        return Err("Security Error: Only absolute paths are allowed".to_string());
    }
    std::fs::read(path).map_err(|e| e.to_string())
}

#[tauri::command]
fn show_in_folder(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .args(["/select,", &path])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .args(["-R", &path])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        let parent = Path::new(&path).parent().unwrap_or(Path::new(""));
        std::process::Command::new("xdg-open")
            .arg(parent)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn get_file_size(path: String) -> Result<u64, String> {
    std::fs::metadata(path)
        .map(|m| m.len())
        .map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let startup_files: Vec<String> = std::env::args()
        .skip(1)
        .filter(|arg| !arg.starts_with('-') && !arg.starts_with('/') && Path::new(arg).is_file())
        .collect();

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(EncoderCache(Mutex::new(HashMap::new())))
        .manage(ffmpeg_runtime::FfmpegRuntimeState::new())
        .manage(StartupFilesState(Mutex::new(startup_files)))
        .invoke_handler(tauri::generate_handler![
            ffmpeg_runtime::check_ffmpeg_runtime,
            ffmpeg_runtime::ensure_ffmpeg_runtime,
            take_startup_files,
            probe::detect_hardware_tier,
            compress::compress_video,
            compress::compress_image,
            compress::compress_audio,
            clear_stop_flag,
            stop_job,
            read_file_bytes,
            get_file_size,
            compress::compress_video_target_size,
            compress::compress_image_target_size,
            show_in_folder
        ])
        .on_window_event(|_window, event| {
            if let WindowEvent::Destroyed = event {
                kill_active_ffmpeg();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::probe::{
        parse_ffmpeg_duration, parse_media_probe, select_auto_quality_profile, MediaProbe,
    };
    use super::process::get_cpu_threads_for_mode;

    #[test]
    fn parses_fractional_ffmpeg_duration() {
        let stderr = "  Duration: 01:02:03.45, start: 0.000000, bitrate: 1500 kb/s";
        let d = parse_ffmpeg_duration(stderr).unwrap();
        assert!((d - 3723.45).abs() < 1e-6);
    }

    #[test]
    fn parses_resolution_bitrate_and_audio_presence() {
        let sample = "  Duration: 00:05:10.50, start: 0.000000, bitrate: 14200 kb/s\n    Stream #0:0: Video: hevc (Main), yuv420p, 3840x2160, 29.97 fps\n    Stream #0:1: Audio: aac, 48000 Hz";
        let p = parse_media_probe(sample);
        assert!((p.duration - 310.5).abs() < 1e-6);
        assert_eq!(p.width, 3840);
        assert_eq!(p.height, 2160);
        assert!((p.bitrate_kbps - 14200.0).abs() < 1e-6);
        assert!(p.has_audio);
    }

    #[test]
    fn handles_missing_or_na_duration() {
        assert_eq!(parse_ffmpeg_duration("  Duration: N/A, start: 0.0"), None);
        assert_eq!(parse_ffmpeg_duration("no duration header here"), None);
        assert_eq!(parse_ffmpeg_duration("Duration: 00:00:00.00, bitrate: 0"), None);
    }

    #[test]
    fn computes_safe_cpu_thread_bounds_across_modes() {
        for mode in ["eco", "balanced", "turbo"] {
            for is_4k in [false, true] {
                let (workers, frames) = get_cpu_threads_for_mode(mode, is_4k);
                assert!(workers >= 1);
                assert!(frames >= 1 && frames <= workers);
            }
        }
        let (eco_w, eco_f) = get_cpu_threads_for_mode("eco", true);
        let (turbo_w, _) = get_cpu_threads_for_mode("turbo", true);
        assert_eq!(eco_f, 1);
        assert!(eco_w <= turbo_w);
    }

    #[test]
    fn picks_auto_quality_profile_from_probe_and_overrides() {
        let high_4k = MediaProbe {
            duration: 120.0,
            width: 3840,
            height: 2160,
            bitrate_kbps: 24000.0,
            has_audio: true,
        };
        let low_4k = MediaProbe {
            duration: 3.0,
            width: 3840,
            height: 2160,
            bitrate_kbps: 1680.0,
            has_audio: false,
        };
        let unknown_4k = MediaProbe {
            duration: 10.0,
            width: 3840,
            height: 2160,
            bitrate_kbps: 0.0,
            has_audio: true,
        };
        let standard_1080 = MediaProbe {
            duration: 60.0,
            width: 1920,
            height: 1080,
            bitrate_kbps: 5000.0,
            has_audio: true,
        };
        let high_1080 = MediaProbe {
            duration: 60.0,
            width: 1920,
            height: 1080,
            bitrate_kbps: 14000.0,
            has_audio: true,
        };

        assert_eq!(select_auto_quality_profile(&high_4k, None), "high");
        assert_eq!(select_auto_quality_profile(&unknown_4k, Some("auto")), "high");
        assert_eq!(select_auto_quality_profile(&high_1080, None), "high");
        assert_eq!(select_auto_quality_profile(&low_4k, None), "balanced");
        assert_eq!(select_auto_quality_profile(&standard_1080, None), "balanced");
        assert_eq!(select_auto_quality_profile(&standard_1080, Some("compact")), "compact");
        assert_eq!(select_auto_quality_profile(&low_4k, Some("high")), "high");
    }
}
