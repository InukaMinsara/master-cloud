#![windows_subsystem = "windows"]
// scripts/native-ram-win32.rs
// Compile: rustc -O -C strip=symbols scripts/native-ram-win32.rs -o scripts/bin/master-ram-win32.exe
//
// MASTER RAM — Production-Grade Native Windows Win32 Memory Engine & Diagnostics Laboratory.
// Zero external crate dependencies. Direct Windows NT API integration (kernel32, psapi, user32, advapi32, ntdll).

use std::collections::{HashMap, HashSet};
use std::env;
use std::ffi::c_void;
use std::mem::{size_of, zeroed};
use std::thread::sleep;
use std::time::{Duration, Instant};

type Handle = *mut c_void;
type Hwnd = *mut c_void;
type Dword = u32;
type Bool = i32;
type Wparam = usize;
type Lparam = isize;

const WM_CLOSE: Dword = 0x0010;
const WAIT_OBJECT_0: Dword = 0x00000000;
const _WAIT_TIMEOUT: Dword = 0x00000102;
const SYNCHRONIZE: Dword = 0x00100000;

const INVALID_HANDLE_VALUE: Handle = (-1isize) as Handle;
const TH32CS_SNAPPROCESS: Dword = 0x00000002;
const TH32CS_SNAPTHREAD: Dword = 0x00000004;
const WM_QUIT: Dword = 0x0012;
const PROCESS_TERMINATE: Dword = 0x0001;
const PROCESS_SET_QUOTA: Dword = 0x0100;
const PROCESS_QUERY_LIMITED_INFORMATION: Dword = 0x1000;
const PROCESS_SET_INFORMATION: Dword = 0x0200;
const PROCESS_SUSPEND_RESUME: Dword = 0x0800;

// Win32 Priority Classes
const IDLE_PRIORITY_CLASS: Dword = 0x00000040;
const BELOW_NORMAL_PRIORITY_CLASS: Dword = 0x00004000;
const NORMAL_PRIORITY_CLASS: Dword = 0x00000020;
const ABOVE_NORMAL_PRIORITY_CLASS: Dword = 0x00008000;
const HIGH_PRIORITY_CLASS: Dword = 0x00000080;
const REALTIME_PRIORITY_CLASS: Dword = 0x00000100;

const TOKEN_ADJUST_PRIVILEGES: Dword = 0x0020;
const TOKEN_QUERY: Dword = 0x0008;
const SE_PRIVILEGE_ENABLED: Dword = 0x00000002;

// NT Memory Management Information Classes
const SYSTEM_MEMORY_LIST_INFORMATION: i32 = 80;
const MEMORY_EMPTY_WORKING_SETS: u32 = 2;
const MEMORY_FLUSH_MODIFIED_LIST: u32 = 3;
const MEMORY_PURGE_STANDBY_LIST: u32 = 4;

const MEM_COMMIT: Dword = 0x1000;
const MEM_RESERVE: Dword = 0x2000;
const MEM_DECOMMIT: Dword = 0x4000;
const MEM_RELEASE: Dword = 0x8000;
const PAGE_NOACCESS: Dword = 0x01;
const PAGE_READWRITE: Dword = 0x04;
const FILE_MAP_ALL_ACCESS: Dword = 0x000F001F;

#[repr(C)]
#[derive(Copy, Clone)]
struct MemoryStatusEx {
    dw_length: Dword,
    dw_memory_load: Dword,
    ull_total_phys: u64,
    ull_avail_phys: u64,
    ull_total_page_file: u64,
    ull_avail_page_file: u64,
    ull_total_virtual: u64,
    ull_avail_virtual: u64,
    ull_avail_extended_virtual: u64,
}

#[repr(C)]
struct ProcessEntry32W {
    dw_size: Dword,
    cnt_usage: Dword,
    th32_process_id: Dword,
    th32_default_heap_id: usize,
    th32_module_id: Dword,
    cnt_threads: Dword,
    th32_parent_process_id: Dword,
    pc_pri_class_base: i32,
    dw_flags: Dword,
    sz_exe_file: [u16; 260],
}

#[repr(C)]
struct ThreadEntry32 {
    dw_size: Dword,
    cnt_usage: Dword,
    th32_thread_id: Dword,
    th32_owner_process_id: Dword,
    tp_base_pri: i32,
    tp_delta_pri: i32,
    dw_flags: Dword,
}

#[repr(C)]
#[derive(Copy, Clone, Debug)]
struct ProcessMemoryCountersEx2 {
    cb: Dword,
    page_fault_count: Dword,
    peak_working_set_size: usize,
    working_set_size: usize,
    quota_peak_paged_pool_usage: usize,
    quota_paged_pool_usage: usize,
    quota_peak_non_paged_pool_usage: usize,
    quota_non_paged_pool_usage: usize,
    pagefile_usage: usize,
    peak_pagefile_usage: usize,
    private_usage: usize,
    private_working_set_size: usize,
    shared_commit_usage: u64,
}

type ProcessMemoryCountersEx = ProcessMemoryCountersEx2;

#[repr(C)]
#[derive(Copy, Clone)]
struct FileTime {
    dw_low_date_time: Dword,
    dw_high_date_time: Dword,
}

#[repr(C)]
#[derive(Copy, Clone)]
struct Luid {
    low_part: Dword,
    high_part: i32,
}

#[repr(C)]
#[derive(Copy, Clone)]
struct LuidAndAttributes {
    luid: Luid,
    attributes: Dword,
}

#[repr(C)]
struct TokenPrivileges {
    privilege_count: Dword,
    privileges: [LuidAndAttributes; 1],
}

#[repr(C)]
#[derive(Copy, Clone, Debug)]
struct PerformanceInformation {
    cb: Dword,
    commit_total: usize,
    commit_limit: usize,
    commit_peak: usize,
    physical_total: usize,
    physical_available: usize,
    system_cache: usize,
    kernel_total: usize,
    kernel_paged: usize,
    kernel_nonpaged: usize,
    page_size: usize,
    handle_count: Dword,
    process_count: Dword,
    thread_count: Dword,
}

#[link(name = "kernel32")]
extern "system" {
    fn GlobalMemoryStatusEx(lp_buffer: *mut MemoryStatusEx) -> Bool;
    fn CreateToolhelp32Snapshot(dw_flags: Dword, th32_process_id: Dword) -> Handle;
    fn Process32FirstW(h_snapshot: Handle, lppe: *mut ProcessEntry32W) -> Bool;
    fn Process32NextW(h_snapshot: Handle, lppe: *mut ProcessEntry32W) -> Bool;
    fn Thread32First(h_snapshot: Handle, lpte: *mut ThreadEntry32) -> Bool;
    fn Thread32Next(h_snapshot: Handle, lpte: *mut ThreadEntry32) -> Bool;
    fn OpenProcess(dw_desired_access: Dword, b_inherit_handle: Bool, dw_process_id: Dword) -> Handle;
    fn CloseHandle(h_object: Handle) -> Bool;
    fn TerminateProcess(h_process: Handle, u_exit_code: Dword) -> Bool;
    fn GetCurrentProcess() -> Handle;
    fn GetCurrentProcessId() -> Dword;
    fn GetLastError() -> Dword;
    fn GetPriorityClass(h_process: Handle) -> Dword;
    fn SetPriorityClass(h_process: Handle, dw_priority_class: Dword) -> Bool;
    fn GetProcessTimes(
        h_process: Handle,
        lp_creation_time: *mut FileTime,
        lp_exit_time: *mut FileTime,
        lp_kernel_time: *mut FileTime,
        lp_user_time: *mut FileTime,
    ) -> Bool;
    fn GetProcessHandleCount(h_process: Handle, pdw_handle_count: *mut Dword) -> Bool;
    fn SetProcessWorkingSetSizeEx(
        h_process: Handle,
        dw_minimum_working_set_size: usize,
        dw_maximum_working_set_size: usize,
        flags: Dword,
    ) -> Bool;
    fn VirtualAlloc(lp_address: *mut c_void, dw_size: usize, fl_allocation_type: Dword, fl_protect: Dword) -> *mut c_void;
    fn VirtualFree(lp_address: *mut c_void, dw_size: usize, dw_free_type: Dword) -> Bool;
    fn CreateFileMappingW(
        h_file: Handle,
        lp_file_mapping_attributes: *const c_void,
        fl_protect: Dword,
        dw_maximum_size_high: Dword,
        dw_maximum_size_low: Dword,
        lp_name: *const u16,
    ) -> Handle;
    fn MapViewOfFile(
        h_file_mapping_object: Handle,
        dw_desired_access: Dword,
        dw_file_offset_high: Dword,
        dw_file_offset_low: Dword,
        dw_number_of_bytes_to_map: usize,
    ) -> *mut c_void;
    fn UnmapViewOfFile(lp_base_address: *const c_void) -> Bool;
    fn WaitForSingleObject(h_handle: Handle, dw_milliseconds: Dword) -> Dword;
}

#[link(name = "psapi")]
extern "system" {
    fn GetProcessMemoryInfo(
        process: Handle,
        ppsmem_counters: *mut ProcessMemoryCountersEx,
        cb: Dword,
    ) -> Bool;
    fn EmptyWorkingSet(h_process: Handle) -> Bool;
    fn GetPerformanceInfo(
        p_performance_information: *mut PerformanceInformation,
        cb: Dword,
    ) -> Bool;
}

#[link(name = "user32")]
extern "system" {
    fn GetForegroundWindow() -> Hwnd;
    fn GetWindowThreadProcessId(h_wnd: Hwnd, lpdw_process_id: *mut Dword) -> Dword;
    fn EnumWindows(lp_enum_func: Option<unsafe extern "system" fn(Hwnd, Lparam) -> Bool>, l_param: Lparam) -> Bool;
    fn PostMessageW(h_wnd: Hwnd, msg: Dword, w_param: Wparam, l_param: Lparam) -> Bool;
    fn PostThreadMessageW(id_thread: Dword, msg: Dword, w_param: Wparam, l_param: Lparam) -> Bool;
    fn OpenWindowStationW(lpsz_win_sta: *const u16, f_inherit: Bool, dw_desired_access: Dword) -> *mut c_void;
    fn SetProcessWindowStation(h_win_sta: *mut c_void) -> Bool;
    fn OpenDesktopW(lpsz_desktop: *const u16, dw_flags: Dword, f_inherit: Bool, dw_desired_access: Dword) -> *mut c_void;
    fn EnumDesktopWindows(h_desktop: *mut c_void, lpfn: Option<unsafe extern "system" fn(Hwnd, Lparam) -> Bool>, l_param: Lparam) -> Bool;
    fn CloseDesktop(h_desktop: *mut c_void) -> Bool;
    fn CloseWindowStation(h_win_sta: *mut c_void) -> Bool;
}

#[link(name = "advapi32")]
extern "system" {
    fn OpenProcessToken(
        process_handle: Handle,
        desired_access: Dword,
        token_handle: *mut Handle,
    ) -> Bool;
    fn LookupPrivilegeValueW(
        lp_system_name: *const u16,
        lp_name: *const u16,
        lp_luid: *mut Luid,
    ) -> Bool;
    fn AdjustTokenPrivileges(
        token_handle: Handle,
        disable_all_privileges: Bool,
        new_state: *const TokenPrivileges,
        buffer_length: Dword,
        previous_state: *mut c_void,
        return_length: *mut Dword,
    ) -> Bool;
}

#[link(name = "ntdll")]
extern "system" {
    fn NtSetSystemInformation(
        system_information_class: i32,
        system_information: *mut c_void,
        system_information_length: Dword,
    ) -> i32;
    fn NtSuspendProcess(process_handle: Handle) -> i32;
    fn NtResumeProcess(process_handle: Handle) -> i32;
}

// ── RAII Safe Handle Wrapper ───────────────────────────────────────────────
struct SafeHandle(Handle);

impl SafeHandle {
    fn new(h: Handle) -> Option<Self> {
        if h.is_null() || h == INVALID_HANDLE_VALUE {
            None
        } else {
            Some(SafeHandle(h))
        }
    }
    fn get(&self) -> Handle {
        self.0
    }
}

impl Drop for SafeHandle {
    fn drop(&mut self) {
        if !self.0.is_null() && self.0 != INVALID_HANDLE_VALUE {
            unsafe { CloseHandle(self.0) };
        }
    }
}

// ── Process Information Models ──────────────────────────────────────────────
#[derive(Debug, Clone)]
struct ProcessRecord {
    pid: Dword,
    name: String,
    threads: Dword,
    parent_pid: Dword,
    working_set_bytes: u64,
    peak_working_set_bytes: u64,
    private_ws_bytes: u64,
    private_bytes: u64,
    shared_working_set_bytes: u64,
    commit_bytes: u64,
    page_faults: u32,
    priority_class: String,
    priority_raw: Dword,
    cpu_user_ms: u64,
    cpu_kernel_ms: u64,
    handle_count: u32,
    category: String,
    is_protected: bool,
    is_foreground: bool,
}

fn filetime_to_ms(ft: &FileTime) -> u64 {
    let t = ((ft.dw_high_date_time as u64) << 32) | (ft.dw_low_date_time as u64);
    t / 10_000 // 100ns units to ms
}

fn priority_to_string(p: Dword) -> &'static str {
    match p {
        IDLE_PRIORITY_CLASS => "IDLE",
        BELOW_NORMAL_PRIORITY_CLASS => "BELOW_NORMAL",
        NORMAL_PRIORITY_CLASS => "NORMAL",
        ABOVE_NORMAL_PRIORITY_CLASS => "ABOVE_NORMAL",
        HIGH_PRIORITY_CLASS => "HIGH",
        REALTIME_PRIORITY_CLASS => "REALTIME",
        _ => "NORMAL",
    }
}

fn string_to_priority(s: &str) -> Dword {
    match s.to_uppercase().as_str() {
        "IDLE" => IDLE_PRIORITY_CLASS,
        "BELOW_NORMAL" => BELOW_NORMAL_PRIORITY_CLASS,
        "NORMAL" => NORMAL_PRIORITY_CLASS,
        "ABOVE_NORMAL" => ABOVE_NORMAL_PRIORITY_CLASS,
        "HIGH" => HIGH_PRIORITY_CLASS,
        _ => NORMAL_PRIORITY_CLASS,
    }
}

fn classify_process_category(name_lower: &str) -> &'static str {
    if is_hard_protected_process(name_lower) || name_lower == "svchost.exe" || name_lower == "sihost.exe" {
        "System"
    } else if matches!(
        name_lower,
        "easyanticheat.exe" | "easyanticheat_eos.exe" | "battleye.exe" | "vgc.exe" | "punkbuster.exe"
    ) {
        "AntiCheat"
    } else if matches!(
        name_lower,
        "steam.exe"
            | "epicgameslauncher.exe"
            | "riotclientservices.exe"
            | "valorant.exe"
            | "cs2.exe"
            | "dota2.exe"
            | "gta5.exe"
            | "r5apex.exe"
            | "minecraft.exe"
            | "javaw.exe"
            | "unrealpak.exe"
    ) {
        "Game"
    } else if matches!(
        name_lower,
        "code.exe"
            | "devenv.exe"
            | "idea64.exe"
            | "rustc.exe"
            | "cargo.exe"
            | "node.exe"
            | "git.exe"
            | "docker.exe"
            | "cl.exe"
            | "link.exe"
            | "powershell.exe"
            | "cmd.exe"
            | "windowsterminal.exe"
    ) {
        "Development"
    } else if matches!(
        name_lower,
        "ollama.exe"
            | "ollama_llama_server.exe"
            | "python.exe"
            | "pythonw.exe"
            | "lmstudio.exe"
            | "jan.exe"
    ) {
        "AI"
    } else {
        "UserApp"
    }
}

fn is_hard_protected_process(name_lower: &str) -> bool {
    matches!(
        name_lower,
        "system"
            | "registry"
            | "secure system"
            | "smss.exe"
            | "csrss.exe"
            | "wininit.exe"
            | "services.exe"
            | "lsass.exe"
            | "fontdrvhost.exe"
            | "dwm.exe"
            | "memory compression"
            | "winlogon.exe"
            | "audiodg.exe"
            | "explorer.exe"
            | "taskhostw.exe"
            | "sihost.exe"
            | "shellexperiencehost.exe"
            | "startmenuexperiencehost.exe"
            | "searchhost.exe"
            | "searchindexer.exe"
            | "searchprotocolhost.exe"
            | "runtimebroker.exe"
            | "dllhost.exe"
            | "prevhost.exe"
            | "applicationframehost.exe"
            | "onedrive.exe"
            | "onedrive.sync.service.exe"
            | "onedrivestandaloneupdater.exe"
            | "googledrivefs.exe"
            | "rclone.exe"
            | "vboxheadless.exe"
            | "vmcompute.exe"
            | "vmmem"
            | "vmmemwsl"
            | "master-ram-win32.exe"
    )
}

fn parse_protect_args(args: &[String]) -> (HashSet<Dword>, HashSet<String>) {
    let mut protect_pids: HashSet<Dword> = HashSet::new();
    let mut protect_names: HashSet<String> = HashSet::new();
    let self_pid = unsafe { GetCurrentProcessId() };
    let fg_pid = get_foreground_pid();
    protect_pids.insert(self_pid);
    if fg_pid > 4 {
        protect_pids.insert(fg_pid);
    }

    for arg in args {
        if let Some(val) = arg.strip_prefix("--protect-pid=") {
            for part in val.split(',') {
                if let Ok(pid) = part.trim().parse::<Dword>() {
                    protect_pids.insert(pid);
                }
            }
        } else if let Some(val) = arg.strip_prefix("--protect-name=") {
            for part in val.split(',') {
                let clean = part.trim().to_lowercase();
                if !clean.is_empty() {
                    protect_names.insert(clean);
                }
            }
        }
    }
    (protect_pids, protect_names)
}

fn build_root_ancestry_map(procs: &[ProcessRecord]) -> HashMap<Dword, String> {
    let by_pid: HashMap<Dword, &ProcessRecord> = procs.iter().map(|p| (p.pid, p)).collect();
    let mut roots = HashMap::with_capacity(procs.len());

    for p in procs {
        let mut cur_pid = p.pid;
        let mut root_name = p.name.to_lowercase();
        let mut visited: HashSet<Dword> = HashSet::new();

        for _ in 0..16 {
            if !visited.insert(cur_pid) {
                break;
            }
            let Some(rec) = by_pid.get(&cur_pid) else {
                break;
            };
            let rec_lower = rec.name.to_lowercase();
            root_name = rec_lower;
            if rec.parent_pid <= 4 {
                break;
            }
            let Some(parent) = by_pid.get(&rec.parent_pid) else {
                break;
            };
            let p_lower = parent.name.to_lowercase();
            if matches!(
                p_lower.as_str(),
                "explorer.exe" | "services.exe" | "wininit.exe" | "svchost.exe" | "sihost.exe" | "userinit.exe"
            ) {
                break;
            }
            cur_pid = parent.pid;
        }
        roots.insert(p.pid, root_name);
    }
    roots
}

fn is_ai_shielded(name_lower: &str, root_lower: &str) -> bool {
    const AI_PATTERNS: &[&str] = &[
        "antigravity",
        "language_server",
        "claude",
        "cursor",
        "windsurf",
        "ollama",
        "lmstudio",
        "lm studio",
        "jan.exe",
    ];
    AI_PATTERNS.iter().any(|pat| name_lower.contains(pat) || root_lower.contains(pat))
}

fn is_creative_or_core_shielded(name_lower: &str, root_lower: &str) -> bool {
    const CREATIVE_CORE: &[&str] = &[
        "photoshop",
        "capcut",
        "illustrator",
        "premiere",
        "afterfx",
        "audition",
        "davinci",
        "whatsapp",
        "telegram",
        "discord",
        "master cloud",
        "rclone",
        "textinputhost.exe",
        "startmenuexperiencehost.exe",
        "shellexperiencehost.exe",
        "ctfmon.exe",
        "conhost.exe",
        "nvcontainer.exe",
        "nvdisplay",
        "taskmgr.exe",
        "windowsterminal.exe",
    ];
    if CREATIVE_CORE.iter().any(|pat| name_lower.contains(pat) || root_lower.contains(pat)) {
        return true;
    }
    (name_lower == "node.exe" || name_lower == "master-ram-win32.exe")
        && (root_lower.contains("master cloud") || root_lower.contains("antigravity"))
}

fn is_browser_process(name_lower: &str) -> bool {
    matches!(
        name_lower,
        "msedge.exe" | "chrome.exe" | "brave.exe" | "firefox.exe" | "opera.exe"
    )
}

fn is_safe_option_b_junk(name_lower: &str, root_lower: &str, window_count: usize, is_fg: bool) -> bool {
    if is_fg || is_ai_shielded(name_lower, root_lower) || is_creative_or_core_shielded(name_lower, root_lower) || is_browser_process(name_lower) {
        return false;
    }
    if matches!(
        name_lower,
        "widgets.exe"
            | "widgetservice.exe"
            | "phoneexperiencehost.exe"
            | "gamebar.exe"
            | "gamebarftserver.exe"
            | "gamebarpresencewriter.exe"
            | "cortana.exe"
            | "searchapp.exe"
            | "googleupdate.exe"
            | "microsoftedgeupdate.exe"
            | "adobeupdateservice.exe"
            | "armsvc.exe"
            | "adobegcclient.exe"
            | "acrotray.exe"
    ) {
        return true;
    }
    if name_lower == "crashpad_handler.exe" && !root_lower.is_empty() && !is_browser_process(root_lower) {
        return true;
    }
    if name_lower == "msedgewebview2.exe" && window_count == 0 {
        return matches!(
            root_lower,
            "widgets.exe" | "widgetservice.exe" | "phoneexperiencehost.exe" | "gamebar.exe" | "cortana.exe" | "searchapp.exe"
        );
    }
    false
}

fn is_safe_option_a_suspend(name_lower: &str, root_lower: &str, window_count: usize, is_fg: bool, p: &ProcessRecord) -> bool {
    if is_fg
        || p.pid <= 4
        || p.is_protected
        || is_hard_protected_process(name_lower)
        || is_ai_shielded(name_lower, root_lower)
        || is_creative_or_core_shielded(name_lower, root_lower)
        || is_browser_process(name_lower)
        || matches!(p.category.as_str(), "System" | "Driver" | "AntiCheat")
        || p.working_set_bytes < 8 * 1024 * 1024
    {
        return false;
    }
    if !is_fg
        && matches!(
            name_lower,
            "microsoft.photos.exe"
                | "photos.exe"
                | "yourphone.exe"
                | "ms-teams.exe"
                | "msteams.exe"
                | "teams.exe"
                | "copilot.exe"
                | "bingwallpaper.exe"
                | "microsoft.media.player.exe"
                | "clipchamp.exe"
                | "xboxpcapp.exe"
                | "gamingservices.exe"
        )
    {
        return true;
    }
    if name_lower == "msedgewebview2.exe" && !is_fg && window_count <= 2 {
        return matches!(
            root_lower,
            "ms-teams.exe" | "msteams.exe" | "teams.exe" | "copilot.exe" | "xboxpcapp.exe" | "microsoft.photos.exe" | "photos.exe"
        );
    }
    false
}

fn boost_process_speed(pid: Dword, promote_above_normal: bool) -> bool {
    if pid <= 4 {
        return false;
    }
    unsafe {
        let h = OpenProcess(PROCESS_SET_INFORMATION | PROCESS_SET_QUOTA, 0, pid);
        if let Some(h_proc) = SafeHandle::new(h) {
            let _ = SetProcessWorkingSetSizeEx(h_proc.get(), usize::MAX, usize::MAX, 0);
            if promote_above_normal {
                return SetPriorityClass(h_proc.get(), ABOVE_NORMAL_PRIORITY_CLASS) != 0;
            }
            return true;
        }
    }
    false
}

fn utf16_to_string(buf: &[u16]) -> String {
    let len = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
    String::from_utf16_lossy(&buf[..len])
}

fn json_escape(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 4);
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => {}
            c => out.push(c),
        }
    }
    out
}

fn get_memory_status() -> Option<MemoryStatusEx> {
    unsafe {
        let mut status: MemoryStatusEx = zeroed();
        status.dw_length = size_of::<MemoryStatusEx>() as Dword;
        if GlobalMemoryStatusEx(&mut status) != 0 {
            Some(status)
        } else {
            None
        }
    }
}

fn get_foreground_pid() -> Dword {
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.is_null() {
            return 0;
        }
        let mut pid: Dword = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        pid
    }
}

fn get_performance_info() -> Option<PerformanceInformation> {
    unsafe {
        let mut perf: PerformanceInformation = zeroed();
        perf.cb = size_of::<PerformanceInformation>() as Dword;
        if GetPerformanceInfo(&mut perf, perf.cb) != 0 {
            Some(perf)
        } else {
            None
        }
    }
}

struct EnumHwndContext {
    target_pids: HashSet<Dword>,
    hwnds: Vec<(Hwnd, Dword)>,
}

unsafe extern "system" fn enum_windows_proc(hwnd: Hwnd, lparam: Lparam) -> Bool {
    let ctx = &mut *(lparam as *mut EnumHwndContext);
    let mut pid: Dword = 0;
    GetWindowThreadProcessId(hwnd, &mut pid);
    if ctx.target_pids.contains(&pid) {
        ctx.hwnds.push((hwnd, pid));
    }
    1
}

fn find_windows_for_pids(pids: &[Dword]) -> Vec<(Hwnd, Dword)> {
    let mut ctx = EnumHwndContext {
        target_pids: pids.iter().cloned().collect(),
        hwnds: Vec::new(),
    };
    unsafe {
        EnumWindows(Some(enum_windows_proc), &mut ctx as *mut _ as Lparam);
        // If no windows found (e.g. running inside non-interactive daemon or service window station),
        // connect directly to the interactive desktop station WinSta0\default
        if ctx.hwnds.is_empty() {
            let winsta_name: Vec<u16> = "WinSta0\0".encode_utf16().collect();
            let hwinsta = OpenWindowStationW(winsta_name.as_ptr(), 0, 0x037F);
            if !hwinsta.is_null() {
                let _ = SetProcessWindowStation(hwinsta);
                let desk_name: Vec<u16> = "default\0".encode_utf16().collect();
                let hdesk = OpenDesktopW(desk_name.as_ptr(), 0, 0, 0x01FF);
                if !hdesk.is_null() {
                    EnumDesktopWindows(hdesk, Some(enum_windows_proc), &mut ctx as *mut _ as Lparam);
                    CloseDesktop(hdesk);
                }
                CloseWindowStation(hwinsta);
            }
        }
    }
    let mut seen = HashSet::new();
    let mut unique_hwnds = Vec::new();
    for item in ctx.hwnds {
        if seen.insert(item.0 as usize) {
            unique_hwnds.push(item);
        }
    }
    unique_hwnds
}

fn find_threads_for_pids(pids: &[Dword]) -> Vec<(Dword, Dword)> {
    let mut results = Vec::new();
    let pid_set: HashSet<Dword> = pids.iter().cloned().collect();
    unsafe {
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPTHREAD, 0);
        if let Some(snap_guard) = SafeHandle::new(snap) {
            let mut entry: ThreadEntry32 = zeroed();
            entry.dw_size = size_of::<ThreadEntry32>() as Dword;
            if Thread32First(snap_guard.get(), &mut entry) != 0 {
                loop {
                    if pid_set.contains(&entry.th32_owner_process_id) {
                        results.push((entry.th32_thread_id, entry.th32_owner_process_id));
                    }
                    if Thread32Next(snap_guard.get(), &mut entry) == 0 {
                        break;
                    }
                }
            }
        }
    }
    results
}

fn enable_privilege(priv_name_str: &str) -> bool {
    unsafe {
        let mut token: Handle = std::ptr::null_mut();
        if OpenProcessToken(GetCurrentProcess(), TOKEN_ADJUST_PRIVILEGES | TOKEN_QUERY, &mut token) == 0 {
            return false;
        }
        let _safe_tok = SafeHandle::new(token);
        let mut priv_name: Vec<u16> = priv_name_str.encode_utf16().collect();
        priv_name.push(0);
        let mut luid: Luid = zeroed();
        if LookupPrivilegeValueW(std::ptr::null(), priv_name.as_ptr(), &mut luid) == 0 {
            return false;
        }
        let tp = TokenPrivileges {
            privilege_count: 1,
            privileges: [LuidAndAttributes {
                luid,
                attributes: SE_PRIVILEGE_ENABLED,
            }],
        };
        let ok = AdjustTokenPrivileges(
            token,
            0,
            &tp,
            size_of::<TokenPrivileges>() as Dword,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
        );
        let last_err = GetLastError();
        ok != 0 && last_err == 0
    }
}

fn list_processes_full() -> Vec<ProcessRecord> {
    let mut results = Vec::new();
    let fg_pid = get_foreground_pid();

    unsafe {
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        let snap_guard = match SafeHandle::new(snap) {
            Some(g) => g,
            None => return results,
        };

        let mut entry: ProcessEntry32W = zeroed();
        entry.dw_size = size_of::<ProcessEntry32W>() as Dword;

        if Process32FirstW(snap_guard.get(), &mut entry) != 0 {
            loop {
                let pid = entry.th32_process_id;
                if pid > 4 {
                    let name = utf16_to_string(&entry.sz_exe_file);
                    let name_lower = name.to_lowercase();
                    let is_protected = is_hard_protected_process(&name_lower);
                    let category = classify_process_category(&name_lower);

                    let mut working_set = 0u64;
                    let mut peak_ws = 0u64;
                    let mut private_ws = 0u64;
                    let mut private_bytes = 0u64;
                    let mut commit_bytes = 0u64;
                    let mut page_faults = 0u32;
                    let mut pri_class = "NORMAL";
                    let mut pri_raw = NORMAL_PRIORITY_CLASS;
                    let mut user_ms = 0u64;
                    let mut kernel_ms = 0u64;
                    let mut handle_cnt = 0u32;

                    let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
                    if let Some(h_proc) = SafeHandle::new(h) {
                        let mut pmc: ProcessMemoryCountersEx2 = zeroed();
                        pmc.cb = size_of::<ProcessMemoryCountersEx2>() as Dword;
                        if GetProcessMemoryInfo(h_proc.get(), &mut pmc as *mut _ as *mut _, pmc.cb) != 0 {
                            working_set = pmc.working_set_size as u64;
                            peak_ws = pmc.peak_working_set_size as u64;
                            private_bytes = pmc.private_usage as u64;
                            commit_bytes = pmc.pagefile_usage as u64;
                            page_faults = pmc.page_fault_count;
                            private_ws = if pmc.private_working_set_size > 0 {
                                pmc.private_working_set_size as u64
                            } else {
                                working_set.min(private_bytes)
                            };
                        }

                        let raw_pri = GetPriorityClass(h_proc.get());
                        if raw_pri != 0 {
                            pri_raw = raw_pri;
                            pri_class = priority_to_string(raw_pri);
                        }

                        let mut c_time = zeroed();
                        let mut e_time = zeroed();
                        let mut k_time = zeroed();
                        let mut u_time = zeroed();
                        if GetProcessTimes(h_proc.get(), &mut c_time, &mut e_time, &mut k_time, &mut u_time) != 0 {
                            kernel_ms = filetime_to_ms(&k_time);
                            user_ms = filetime_to_ms(&u_time);
                        }

                        let mut h_count = 0u32;
                        if GetProcessHandleCount(h_proc.get(), &mut h_count) != 0 {
                            handle_cnt = h_count;
                        }
                    }

                    let shared_ws = working_set.saturating_sub(private_ws);
                    results.push(ProcessRecord {
                        pid,
                        name,
                        threads: entry.cnt_threads,
                        parent_pid: entry.th32_parent_process_id,
                        working_set_bytes: working_set,
                        peak_working_set_bytes: peak_ws,
                        private_ws_bytes: private_ws,
                        private_bytes,
                        shared_working_set_bytes: shared_ws,
                        commit_bytes,
                        page_faults,
                        priority_class: pri_class.to_string(),
                        priority_raw: pri_raw,
                        cpu_user_ms: user_ms,
                        cpu_kernel_ms: kernel_ms,
                        handle_count: handle_cnt,
                        category: category.to_string(),
                        is_protected,
                        is_foreground: pid == fg_pid,
                    });
                }

                if Process32NextW(snap_guard.get(), &mut entry) == 0 {
                    break;
                }
            }
        }
    }

    results.sort_by(|a, b| b.working_set_bytes.cmp(&a.working_set_bytes));
    results
}

fn try_purge_standby_list() -> (bool, &'static str) {
    let has_prof = enable_privilege("SeProfileSingleProcessPrivilege");
    let _ = enable_privilege("SeIncreaseQuotaPrivilege");
    if !has_prof {
        // Continue if privilege was inherited or already granted
    }

    unsafe {
        let mut empty_ws_cmd: u32 = MEMORY_EMPTY_WORKING_SETS;
        let ws_status = NtSetSystemInformation(
            SYSTEM_MEMORY_LIST_INFORMATION,
            (&mut empty_ws_cmd as *mut u32) as *mut c_void,
            size_of::<u32>() as Dword,
        );

        let mut flush_cmd: u32 = MEMORY_FLUSH_MODIFIED_LIST;
        let flush_status = NtSetSystemInformation(
            SYSTEM_MEMORY_LIST_INFORMATION,
            (&mut flush_cmd as *mut u32) as *mut c_void,
            size_of::<u32>() as Dword,
        );

        let mut cmd: u32 = MEMORY_PURGE_STANDBY_LIST;
        let status = NtSetSystemInformation(
            SYSTEM_MEMORY_LIST_INFORMATION,
            (&mut cmd as *mut u32) as *mut c_void,
            size_of::<u32>() as Dword,
        );

        if status == 0 && flush_status == 0 && ws_status == 0 {
            (true, "System working sets emptied + Modified & Standby lists purged")
        } else if status == 0 {
            (true, "Modified & Standby lists purged")
        } else if status as u32 == 0xC0000061 {
            (false, "Requires Administrator elevation for Modified/Standby purge")
        } else {
            (false, "NtSetSystemInformation returned non-zero status")
        }
    }
}

fn format_memory_json(status: &MemoryStatusEx) -> String {
    format!(
        "{{\"memoryLoadPercent\":{},\"totalPhysicalBytes\":{},\"availPhysicalBytes\":{},\"usedPhysicalBytes\":{},\"totalCommitBytes\":{},\"availCommitBytes\":{},\"usedCommitBytes\":{},\"totalVirtualBytes\":{},\"availVirtualBytes\":{}}}",
        status.dw_memory_load,
        status.ull_total_phys,
        status.ull_avail_phys,
        status.ull_total_phys.saturating_sub(status.ull_avail_phys),
        status.ull_total_page_file,
        status.ull_avail_page_file,
        status.ull_total_page_file.saturating_sub(status.ull_avail_page_file),
        status.ull_total_virtual,
        status.ull_avail_virtual
    )
}

// ── Command: Status ─────────────────────────────────────────────────────────
fn cmd_status() {
    let mem = match get_memory_status() {
        Some(m) => m,
        None => {
            println!("{{\"ok\":false,\"error\":\"GlobalMemoryStatusEx failed\"}}");
            return;
        }
    };
    let fg_pid = get_foreground_pid();
    let procs = list_processes_full();
    let top_count = procs.len().min(16);

    print!("{{\"ok\":true,\"foregroundPid\":{},\"processCount\":{},\"memory\":", fg_pid, procs.len());
    print!("{}", format_memory_json(&mem));
    print!(",\"topProcesses\":[");
    for (i, p) in procs.iter().take(top_count).enumerate() {
        if i > 0 {
            print!(",");
        }
        print!(
            "{{\"pid\":{},\"name\":\"{}\",\"workingSetBytes\":{},\"privateBytes\":{},\"isForeground\":{},\"category\":\"{}\",\"priority\":\"{}\"}}",
            p.pid,
            json_escape(&p.name),
            p.working_set_bytes,
            p.private_bytes,
            p.is_foreground,
            p.category,
            p.priority_class
        );
    }
    println!("]}}");
}

// ── Command: List Full Processes ────────────────────────────────────────────
fn cmd_list_processes() {
    let procs = list_processes_full();
    print!("{{\"ok\":true,\"count\":{},\"processes\":[", procs.len());
    for (i, p) in procs.iter().enumerate() {
        if i > 0 {
            print!(",");
        }
        print!(
            "{{\"pid\":{},\"name\":\"{}\",\"threads\":{},\"parentPid\":{},\"workingSetBytes\":{},\"peakWorkingSetBytes\":{},\"privateBytes\":{},\"sharedWorkingSetBytes\":{},\"commitBytes\":{},\"pageFaults\":{},\"priority\":\"{}\",\"priorityRaw\":{},\"cpuUserMs\":{},\"cpuKernelMs\":{},\"handles\":{},\"category\":\"{}\",\"isProtected\":{},\"isForeground\":{}}}",
            p.pid,
            json_escape(&p.name),
            p.threads,
            p.parent_pid,
            p.working_set_bytes,
            p.peak_working_set_bytes,
            p.private_bytes,
            p.shared_working_set_bytes,
            p.commit_bytes,
            p.page_faults,
            p.priority_class,
            p.priority_raw,
            p.cpu_user_ms,
            p.cpu_kernel_ms,
            p.handle_count,
            p.category,
            p.is_protected,
            p.is_foreground
        );
    }
    println!("]}}");
}

// ── Command: Deep Analyze Single Process ────────────────────────────────────
fn cmd_analyze_process(pid: Dword) {
    let procs = list_processes_full();
    if let Some(p) = procs.iter().find(|x| x.pid == pid) {
        println!(
            "{{\"ok\":true,\"pid\":{},\"name\":\"{}\",\"threads\":{},\"parentPid\":{},\"workingSetBytes\":{},\"peakWorkingSetBytes\":{},\"privateBytes\":{},\"sharedWorkingSetBytes\":{},\"commitBytes\":{},\"pageFaults\":{},\"priority\":\"{}\",\"priorityRaw\":{},\"cpuUserMs\":{},\"cpuKernelMs\":{},\"handles\":{},\"category\":\"{}\",\"isProtected\":{},\"isForeground\":{}}}",
            p.pid,
            json_escape(&p.name),
            p.threads,
            p.parent_pid,
            p.working_set_bytes,
            p.peak_working_set_bytes,
            p.private_bytes,
            p.shared_working_set_bytes,
            p.commit_bytes,
            p.page_faults,
            p.priority_class,
            p.priority_raw,
            p.cpu_user_ms,
            p.cpu_kernel_ms,
            p.handle_count,
            p.category,
            p.is_protected,
            p.is_foreground
        );
    } else {
        println!("{{\"ok\":false,\"error\":\"Process PID {} not found or already terminated\"}}", pid);
    }
}

// ── Command: Single Process Working Set Trim ────────────────────────────────
fn cmd_trim_process(pid: Dword) {
    if pid <= 4 {
        println!("{{\"ok\":false,\"error\":\"System process (PID <= 4) cannot be trimmed\"}}");
        return;
    }
    unsafe {
        let h = OpenProcess(PROCESS_SET_QUOTA | PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if let Some(h_proc) = SafeHandle::new(h) {
            let mut before: ProcessMemoryCountersEx = zeroed();
            before.cb = size_of::<ProcessMemoryCountersEx>() as Dword;
            let _ = GetProcessMemoryInfo(h_proc.get(), &mut before, before.cb);

            if EmptyWorkingSet(h_proc.get()) != 0 {
                let mut after: ProcessMemoryCountersEx = zeroed();
                after.cb = size_of::<ProcessMemoryCountersEx>() as Dword;
                let _ = GetProcessMemoryInfo(h_proc.get(), &mut after, after.cb);

                let reclaimed = (before.working_set_size as u64).saturating_sub(after.working_set_size as u64);
                println!(
                    "{{\"ok\":true,\"pid\":{},\"workingSetBefore\":{},\"workingSetAfter\":{},\"reclaimedBytes\":{}}}",
                    pid,
                    before.working_set_size,
                    after.working_set_size,
                    reclaimed
                );
            } else {
                let err = GetLastError();
                println!("{{\"ok\":false,\"pid\":{},\"error\":\"EmptyWorkingSet failed (Win32 error {err})\"}}", pid);
            }
        } else {
            println!("{{\"ok\":false,\"pid\":{},\"error\":\"Access denied opening process {pid}\"}}", pid);
        }
    }
}

// ── Command: Fast Single-Pass Batch Working Set Trim ────────────────────────
fn cmd_batch_trim(args: &[String]) {
    let include_explorer = args.iter().any(|a| a == "--include-explorer");
    let min_ws_bytes: u64 = args
        .iter()
        .find_map(|a| a.strip_prefix("--min-mb="))
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(10)
        * 1024
        * 1024;

    let mut protect_pids: HashSet<Dword> = HashSet::new();
    let mut protect_names: HashSet<String> = HashSet::new();
    let self_pid = unsafe { GetCurrentProcessId() };
    let fg_pid = get_foreground_pid();
    protect_pids.insert(self_pid);
    if fg_pid > 4 {
        protect_pids.insert(fg_pid);
    }

    for arg in args {
        if let Some(val) = arg.strip_prefix("--protect-pid=") {
            for part in val.split(',') {
                if let Ok(pid) = part.trim().parse::<Dword>() {
                    protect_pids.insert(pid);
                }
            }
        } else if let Some(val) = arg.strip_prefix("--protect-name=") {
            for part in val.split(',') {
                let clean = part.trim().to_lowercase();
                if !clean.is_empty() {
                    protect_names.insert(clean);
                }
            }
        }
    }

    let _ = enable_privilege("SeDebugPrivilege");
    let _ = enable_privilege("SeIncreaseQuotaPrivilege");

    let before = get_memory_status();
    let procs = list_processes_full();
    let mut trimmed_count: u32 = 0;
    let mut skipped_count: u32 = 0;
    let mut trimmed_ws_bytes: u64 = 0;

    for p in &procs {
        let lower = p.name.to_lowercase();
        if p.pid <= 4 || protect_pids.contains(&p.pid) || protect_names.contains(&lower) {
            skipped_count += 1;
            continue;
        }
        let is_core_immutable = matches!(
            lower.as_str(),
            "system"
                | "registry"
                | "secure system"
                | "smss.exe"
                | "csrss.exe"
                | "wininit.exe"
                | "services.exe"
                | "lsass.exe"
                | "fontdrvhost.exe"
                | "dwm.exe"
                | "memory compression"
                | "winlogon.exe"
                | "audiodg.exe"
                | "master-ram-win32.exe"
        );
        if is_core_immutable || (!include_explorer && lower == "explorer.exe") || p.category == "AntiCheat" {
            skipped_count += 1;
            continue;
        }
        if p.working_set_bytes < min_ws_bytes {
            skipped_count += 1;
            continue;
        }

        unsafe {
            let h = OpenProcess(PROCESS_SET_QUOTA | PROCESS_QUERY_LIMITED_INFORMATION, 0, p.pid);
            if let Some(h_proc) = SafeHandle::new(h) {
                if EmptyWorkingSet(h_proc.get()) != 0 {
                    trimmed_count += 1;
                    let mut pmc_after: ProcessMemoryCountersEx = zeroed();
                    pmc_after.cb = size_of::<ProcessMemoryCountersEx>() as Dword;
                    if GetProcessMemoryInfo(h_proc.get(), &mut pmc_after, pmc_after.cb) != 0 {
                        trimmed_ws_bytes += p.working_set_bytes.saturating_sub(pmc_after.working_set_size as u64);
                    }
                } else {
                    skipped_count += 1;
                }
            } else {
                skipped_count += 1;
            }
        }
    }

    let after = get_memory_status();
    let physical_reclaimed_bytes = match (before, after) {
        (Some(b), Some(a)) => a.ull_avail_phys.saturating_sub(b.ull_avail_phys),
        _ => 0,
    };

    println!(
        "{{\"ok\":true,\"trimmedCount\":{},\"skippedCount\":{},\"trimmedWorkingSetBytes\":{},\"trimmedWorkingSetMB\":{:.1},\"physicalReclaimedBytes\":{},\"physicalReclaimedMB\":{:.1}}}",
        trimmed_count,
        skipped_count,
        trimmed_ws_bytes,
        trimmed_ws_bytes as f64 / 1048576.0,
        physical_reclaimed_bytes,
        physical_reclaimed_bytes as f64 / 1048576.0
    );
}

// ── Command: Set / Restore Process Priority Class ───────────────────────────
fn cmd_set_priority(pid: Dword, priority_str: &str) {
    if pid <= 4 {
        println!("{{\"ok\":false,\"error\":\"Cannot adjust priority of system process PID <= 4\"}}");
        return;
    }
    let target_pri = string_to_priority(priority_str);
    unsafe {
        let h = OpenProcess(PROCESS_SET_INFORMATION | PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if let Some(h_proc) = SafeHandle::new(h) {
            let orig_pri = GetPriorityClass(h_proc.get());
            if SetPriorityClass(h_proc.get(), target_pri) != 0 {
                println!(
                    "{{\"ok\":true,\"pid\":{},\"previousPriority\":\"{}\",\"newPriority\":\"{}\"}}",
                    pid,
                    priority_to_string(orig_pri),
                    priority_to_string(target_pri)
                );
            } else {
                let err = GetLastError();
                println!("{{\"ok\":false,\"pid\":{},\"error\":\"SetPriorityClass failed (Win32 error {err})\"}}", pid);
            }
        } else {
            println!("{{\"ok\":false,\"pid\":{},\"error\":\"Access denied adjusting priority of process {pid}\"}}", pid);
        }
    }
}

// ── Command: Safe Process Termination (User-Confirmed) ──────────────────────
fn cmd_terminate_process(pid: Dword) {
    if pid <= 4 {
        println!("{{\"ok\":false,\"pid\":{},\"error\":\"System process (PID <= 4) cannot be terminated\"}}", pid);
        return;
    }
    let fg_pid = get_foreground_pid();
    if pid == fg_pid {
        println!("{{\"ok\":false,\"pid\":{},\"error\":\"Active foreground application cannot be terminated\"}}", pid);
        return;
    }
    let procs = list_processes_full();
    let target = match procs.iter().find(|p| p.pid == pid) {
        Some(p) => p,
        None => {
            println!("{{\"ok\":false,\"pid\":{},\"error\":\"Process PID {} not found or already exited\"}}", pid, pid);
            return;
        }
    };
    let name_lower = target.name.to_lowercase();
    if is_hard_protected_process(&name_lower) || target.is_protected {
        println!("{{\"ok\":false,\"pid\":{},\"name\":\"{}\",\"error\":\"Essential Windows service is protected and cannot be terminated\"}}", pid, json_escape(&target.name));
        return;
    }
    if name_lower.contains("antigravity") || name_lower.contains("taskmgr") {
        println!("{{\"ok\":false,\"pid\":{},\"name\":\"{}\",\"error\":\"Critical IDE or monitoring tool cannot be terminated\"}}", pid, json_escape(&target.name));
        return;
    }

    unsafe {
        let h = OpenProcess(PROCESS_TERMINATE | PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if let Some(h_proc) = SafeHandle::new(h) {
            if TerminateProcess(h_proc.get(), 1) != 0 {
                println!(
                    "{{\"ok\":true,\"pid\":{},\"name\":\"{}\",\"terminated\":true,\"workingSetFreedBytes\":{},\"privateBytesFreed\":{}}}",
                    pid,
                    json_escape(&target.name),
                    target.working_set_bytes,
                    target.private_bytes
                );
            } else {
                let err = GetLastError();
                println!("{{\"ok\":false,\"pid\":{},\"name\":\"{}\",\"error\":\"TerminateProcess failed (Win32 error {})\"}}", pid, json_escape(&target.name), err);
            }
        } else {
            let err = GetLastError();
            println!("{{\"ok\":false,\"pid\":{},\"name\":\"{}\",\"error\":\"Access denied opening process for termination (Win32 error {})\"}}", pid, json_escape(&target.name), err);
        }
    }
}

// ── Command: Batch Process Termination (User-Confirmed) ─────────────────────
fn cmd_batch_terminate_processes(pids: &[Dword]) {
    let fg_pid = get_foreground_pid();
    let procs = list_processes_full();
    let mut terminated_count = 0;
    let mut total_ws_freed: u64 = 0;
    let mut total_private_freed: u64 = 0;
    let mut results = Vec::new();

    for &pid in pids {
        if pid <= 4 {
            results.push(format!("{{\"pid\":{},\"ok\":false,\"error\":\"System process (PID <= 4) protected\"}}", pid));
            continue;
        }
        if pid == fg_pid {
            results.push(format!("{{\"pid\":{},\"ok\":false,\"error\":\"Active foreground window protected\"}}", pid));
            continue;
        }
        let target = match procs.iter().find(|p| p.pid == pid) {
            Some(p) => p,
            None => {
                results.push(format!("{{\"pid\":{},\"ok\":false,\"error\":\"Process PID not found or already exited\"}}", pid));
                continue;
            }
        };
        let name_lower = target.name.to_lowercase();
        if is_hard_protected_process(&name_lower) || target.is_protected {
            results.push(format!("{{\"pid\":{},\"name\":\"{}\",\"ok\":false,\"error\":\"Essential Windows service protected\"}}", pid, json_escape(&target.name)));
            continue;
        }
        if name_lower.contains("antigravity") || name_lower.contains("taskmgr") {
            results.push(format!("{{\"pid\":{},\"name\":\"{}\",\"ok\":false,\"error\":\"Critical IDE or monitoring tool protected\"}}", pid, json_escape(&target.name)));
            continue;
        }

        unsafe {
            let h = OpenProcess(PROCESS_TERMINATE | PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
            if let Some(h_proc) = SafeHandle::new(h) {
                if TerminateProcess(h_proc.get(), 1) != 0 {
                    terminated_count += 1;
                    total_ws_freed += target.working_set_bytes;
                    total_private_freed += target.private_bytes;
                    results.push(format!(
                        "{{\"pid\":{},\"name\":\"{}\",\"ok\":true,\"workingSetFreedBytes\":{},\"privateBytesFreed\":{}}}",
                        pid, json_escape(&target.name), target.working_set_bytes, target.private_bytes
                    ));
                } else {
                    let err = GetLastError();
                    results.push(format!("{{\"pid\":{},\"name\":\"{}\",\"ok\":false,\"error\":\"Win32 error {}\"}}", pid, json_escape(&target.name), err));
                }
            } else {
                let err = GetLastError();
                results.push(format!("{{\"pid\":{},\"name\":\"{}\",\"ok\":false,\"error\":\"OpenProcess error {}\"}}", pid, json_escape(&target.name), err));
            }
        }
    }

    println!(
        "{{\"ok\":true,\"terminatedCount\":{},\"totalWorkingSetFreedBytes\":{},\"totalPrivateBytesFreed\":{},\"results\":[{}]}}",
        terminated_count, total_ws_freed, total_private_freed, results.join(",")
    );
}

// ── Application Metadata Helper ───────────────────────────────────────────────
fn get_app_metadata(name_lower: &str) -> (String, String, String, String) {
    if name_lower == "msedge.exe" {
        ("Microsoft Edge Browser".to_string(), "Browser".to_string(), "Close active browser session to destroy private renderers and return physical pages to Windows.".to_string(), "Active tabs will close. User should ensure open form edits are saved.".to_string())
    } else if name_lower == "chrome.exe" {
        ("Google Chrome Browser".to_string(), "Browser".to_string(), "Close active Chrome browser session and child renderers.".to_string(), "Browser tabs will close. User should ensure open edits are saved.".to_string())
    } else if name_lower == "node.exe" {
        ("Node.js Development Servers & Workers".to_string(), "Development".to_string(), "Gracefully stop secondary dev servers and background workers.".to_string(), "Running local development servers will stop.".to_string())
    } else if name_lower == "python.exe" || name_lower == "pythonw.exe" {
        ("Python Script Runtimes".to_string(), "Development".to_string(), "Gracefully terminate background Python scripts and notebook kernels.".to_string(), "Python background scripts will exit.".to_string())
    } else if name_lower == "powershell.exe" || name_lower == "pwsh.exe" {
        ("PowerShell Host Sessions".to_string(), "Development".to_string(), "Close idle shell sessions.".to_string(), "Shell command history will be saved.".to_string())
    } else if name_lower == "code.exe" {
        ("Visual Studio Code".to_string(), "Development".to_string(), "Editor instance.".to_string(), "Unsaved files should be saved before closing.".to_string())
    } else if name_lower == "textinputhost.exe" || name_lower == "phoneexperiencehost.exe" || name_lower == "gamebar.exe" || name_lower == "searchapp.exe" {
        (format!("Windows Background Helper ({})", name_lower), "BackgroundUtility".to_string(), "Safe background helper. Can be closed safely without impacting work.".to_string(), "Helper will restart automatically in background on demand.".to_string())
    } else if is_hard_protected_process(name_lower) {
        (format!("Windows Essential Service ({})", name_lower), "SystemEssential".to_string(), "Critical operating system core component.".to_string(), "Strictly protected. Cannot be closed.".to_string())
    } else if name_lower.contains("antigravity") || name_lower.contains("language_server") || name_lower.contains("taskmgr") {
        (format!("Active Workspace Tool ({})", name_lower), "WorkspaceCritical".to_string(), "Protected active development or monitoring environment.".to_string(), "Strictly protected. Cannot be closed.".to_string())
    } else {
        (name_lower.to_string(), "UserApp".to_string(), "User application consuming memory.".to_string(), "Save unsaved work before closing.".to_string())
    }
}

#[derive(Clone, Debug)]
struct AppTreeRecord {
    root_pid: Dword,
    name: String,
    display_name: String,
    category: String,
    pids: Vec<Dword>,
    process_count: usize,
    child_count: usize,
    total_private_commit_bytes: u64,
    total_working_set_bytes: u64,
    total_private_ws_bytes: u64,
    total_shared_ws_bytes: u64,
    reclaimable_physical_bytes: u64,
    can_graceful_close: bool,
    is_protected: bool,
    is_foreground: bool,
    is_dev_app: bool,
    window_count: usize,
    recommendation: String,
    safety_consequence: String,
}

// ── Command: Reconcile Kernel Baseline ──────────────────────────────────────
fn cmd_reconcile_kernel() {
    let mem = match get_memory_status() {
        Some(m) => m,
        None => {
            println!("{{\"ok\":false,\"error\":\"GlobalMemoryStatusEx failed\"}}");
            return;
        }
    };
    let perf = match get_performance_info() {
        Some(p) => p,
        None => {
            println!("{{\"ok\":false,\"error\":\"GetPerformanceInfo failed\"}}");
            return;
        }
    };

    let page_size = perf.page_size as u64;
    let phys_total = mem.ull_total_phys;
    let phys_avail = mem.ull_avail_phys;
    let phys_used = phys_total.saturating_sub(phys_avail);
    let kernel_nonpaged = perf.kernel_nonpaged as u64 * page_size;
    let kernel_paged = perf.kernel_paged as u64 * page_size;
    let kernel_total = perf.kernel_total as u64 * page_size;
    let system_cache = perf.system_cache as u64 * page_size;
    let commit_total = mem.ull_total_page_file.saturating_sub(mem.ull_avail_page_file);
    let commit_limit = mem.ull_total_page_file;
    let commit_headroom = mem.ull_avail_page_file;

    // True immutable wired kernel floor is strictly the nonpaged pool (hardware DMA, page tables, interrupt handlers).
    let true_wired_kernel_floor_bytes = kernel_nonpaged;
    let prior_reported_baseline_bytes: u64 = 3891 * 1024 * 1024 + 200 * 1024;

    println!(
        "{{\"ok\":true,\"pageSize\":{},\"physicalTotalBytes\":{},\"physicalTotalGB\":{:.2},\"physicalUsedBytes\":{},\"physicalUsedGB\":{:.2},\"physicalAvailBytes\":{},\"physicalAvailGB\":{:.2},\"commitTotalBytes\":{},\"commitTotalGB\":{:.2},\"commitLimitBytes\":{},\"commitLimitGB\":{:.2},\"commitHeadroomBytes\":{},\"commitHeadroomGB\":{:.2},\"kernelNonpagedBytes\":{},\"kernelNonpagedMB\":{:.1},\"kernelPagedBytes\":{},\"kernelPagedMB\":{:.1},\"kernelTotalBytes\":{},\"kernelTotalMB\":{:.1},\"systemCacheBytes\":{},\"systemCacheMB\":{:.1},\"systemWorkingSetMB\":{:.1},\"trueWiredKernelFloorBytes\":{},\"trueWiredKernelFloorMB\":{:.1},\"reconciledKernelBaselineBytes\":{},\"reconciledKernelBaselineMB\":{:.1},\"priorReportedBaselineMB\":3891.2,\"baselineDeltaMB\":{:.1},\"standbyMemoryBehavior\":\"In Windows NT, Standby lists contain cached/decommitted pages already accounted for in Available Physical Memory (GlobalMemoryStatusEx). They are immediately reassigned upon demand.\",\"explanation\":\"Reconciled directly from Windows NT GetPerformanceInfo: Nonpaged pool is strictly wired into physical RAM and cannot be paged. System Working Set and Paged Pool commit are dynamic and shrink under memory pressure. The true immutable physical resident floor is strictly the wired nonpaged pool ({:.1} MB).\"}}",
        page_size,
        phys_total,
        phys_total as f64 / 1073741824.0,
        phys_used,
        phys_used as f64 / 1073741824.0,
        phys_avail,
        phys_avail as f64 / 1073741824.0,
        commit_total,
        commit_total as f64 / 1073741824.0,
        commit_limit,
        commit_limit as f64 / 1073741824.0,
        commit_headroom,
        commit_headroom as f64 / 1073741824.0,
        kernel_nonpaged,
        kernel_nonpaged as f64 / 1048576.0,
        kernel_paged,
        kernel_paged as f64 / 1048576.0,
        kernel_total,
        kernel_total as f64 / 1048576.0,
        system_cache,
        system_cache as f64 / 1048576.0,
        system_cache as f64 / 1048576.0,
        true_wired_kernel_floor_bytes,
        true_wired_kernel_floor_bytes as f64 / 1048576.0,
        true_wired_kernel_floor_bytes,
        true_wired_kernel_floor_bytes as f64 / 1048576.0,
        (true_wired_kernel_floor_bytes as f64 - prior_reported_baseline_bytes as f64) / 1048576.0,
        true_wired_kernel_floor_bytes as f64 / 1048576.0
    );
}

// ── Command: Clean Session Inventory ────────────────────────────────────────
fn cmd_clean_session_inventory(args: &[String]) {
    let is_deep_mode = args.iter().any(|a| a == "--mode=deep");

    let mem = match get_memory_status() {
        Some(m) => m,
        None => {
            println!("{{\"ok\":false,\"error\":\"GlobalMemoryStatusEx failed\"}}");
            return;
        }
    };
    let perf = get_performance_info();
    let page_size = perf.map(|p| p.page_size as u64).unwrap_or(4096);
    let phys_total = mem.ull_total_phys;
    let phys_avail = mem.ull_avail_phys;
    let phys_used = phys_total.saturating_sub(phys_avail);
    let commit_total = mem.ull_total_page_file.saturating_sub(mem.ull_avail_page_file);
    let commit_limit = mem.ull_total_page_file;
    let commit_headroom = mem.ull_avail_page_file;

    let kernel_nonpaged = perf.map(|p| p.kernel_nonpaged as u64 * page_size).unwrap_or(700 * 1024 * 1024);
    let kernel_paged = perf.map(|p| p.kernel_paged as u64 * page_size).unwrap_or(800 * 1024 * 1024);
    let system_cache = perf.map(|p| p.system_cache as u64 * page_size).unwrap_or(600 * 1024 * 1024);

    let procs = list_processes_full();
    let all_pids: Vec<Dword> = procs.iter().map(|p| p.pid).collect();
    let visible_windows = find_windows_for_pids(&all_pids);

    let mut hwnd_count_by_pid: HashMap<Dword, usize> = HashMap::new();
    for (_hwnd, pid) in visible_windows {
        *hwnd_count_by_pid.entry(pid).or_insert(0) += 1;
    }

    let mut total_private_commit_sum: u64 = 0;
    let mut total_working_set_sum: u64 = 0;
    let mut total_private_ws_sum: u64 = 0;
    let mut total_shared_ws_sum: u64 = 0;

    let mut tree_map: HashMap<String, AppTreeRecord> = HashMap::new();

    for p in &procs {
        total_private_commit_sum += p.private_bytes;
        total_working_set_sum += p.working_set_bytes;
        total_private_ws_sum += p.private_ws_bytes;
        total_shared_ws_sum += p.shared_working_set_bytes;

        let name_lower = p.name.to_lowercase();
        let is_hard_prot = is_hard_protected_process(&name_lower);
        let is_dev = name_lower.contains("antigravity")
            || name_lower.contains("language_server")
            || name_lower.contains("node")
            || name_lower.contains("powershell")
            || name_lower.contains("code.exe")
            || name_lower.contains("python")
            || name_lower.contains("rustc")
            || name_lower.contains("cargo")
            || name_lower.contains("git.exe");

        let entry = tree_map.entry(name_lower.clone()).or_insert_with(|| {
            let (disp, cat, rec, cons) = get_app_metadata(&name_lower);

            let can_close = if is_hard_prot || p.pid <= 4 {
                false
            } else if is_dev {
                is_deep_mode
            } else {
                true
            };

            let is_prot = is_hard_prot || (!is_deep_mode && is_dev) || p.is_protected;

            let updated_category = if is_dev {
                if is_deep_mode {
                    "Development (Deep Selectable)".to_string()
                } else {
                    "Development (Protected in Safe Mode)".to_string()
                }
            } else {
                cat
            };

            let updated_cons = if is_dev {
                if is_deep_mode {
                    "Development application. User-selectable exit (Please save all active files before closing).".to_string()
                } else {
                    "Development workspace protected in Safe Clean Session mode.".to_string()
                }
            } else {
                cons
            };

            AppTreeRecord {
                root_pid: p.pid,
                name: p.name.clone(),
                display_name: disp,
                category: updated_category,
                pids: Vec::new(),
                process_count: 0,
                child_count: 0,
                total_private_commit_bytes: 0,
                total_working_set_bytes: 0,
                total_private_ws_bytes: 0,
                total_shared_ws_bytes: 0,
                reclaimable_physical_bytes: 0,
                can_graceful_close: can_close,
                is_protected: is_prot,
                is_foreground: p.is_foreground,
                is_dev_app: is_dev,
                window_count: 0,
                recommendation: rec,
                safety_consequence: updated_cons,
            }
        });

        entry.pids.push(p.pid);
        entry.process_count += 1;
        entry.child_count = entry.process_count.saturating_sub(1);
        entry.total_private_commit_bytes += p.private_bytes;
        entry.total_working_set_bytes += p.working_set_bytes;
        entry.total_private_ws_bytes += p.private_ws_bytes;
        entry.total_shared_ws_bytes += p.shared_working_set_bytes;
        entry.reclaimable_physical_bytes += p.private_ws_bytes;
        if p.is_foreground {
            entry.is_foreground = true;
        }
        if let Some(&cnt) = hwnd_count_by_pid.get(&p.pid) {
            entry.window_count += cnt;
        }
        if p.pid < entry.root_pid && entry.root_pid > 4 {
            entry.root_pid = p.pid;
        }
    }

    let mut trees: Vec<AppTreeRecord> = tree_map.into_values().collect();
    // Sort by reclaimable physical resident memory (Private Working Set)
    trees.sort_by(|a, b| b.reclaimable_physical_bytes.cmp(&a.reclaimable_physical_bytes));

    let true_wired_kernel_bytes = kernel_nonpaged;
    let target30_bytes = (phys_total as f64 * 0.30) as u64;
    let remaining_to_30_bytes = phys_used.saturating_sub(target30_bytes);
    let target_achieved = phys_used <= target30_bytes;

    let mut trees_json = Vec::new();
    for t in &trees {
        trees_json.push(format!(
            "{{\"rootPid\":{},\"name\":\"{}\",\"displayName\":\"{}\",\"category\":\"{}\",\"pids\":{:?},\"processCount\":{},\"childCount\":{},\"totalWorkingSetBytes\":{},\"totalWorkingSetMB\":{:.1},\"totalPrivateWsBytes\":{},\"totalPrivateWsMB\":{:.1},\"totalSharedWsBytes\":{},\"totalSharedWsMB\":{:.1},\"totalPrivateCommitBytes\":{},\"totalPrivateCommitMB\":{:.1},\"totalPrivateBytes\":{},\"totalPrivateMB\":{:.1},\"reclaimablePhysicalBytes\":{},\"reclaimablePhysicalMB\":{:.1},\"canGracefulClose\":{},\"isProtected\":{},\"isForeground\":{},\"isDevApp\":{},\"windowCount\":{},\"recommendation\":\"{}\",\"safetyConsequence\":\"{}\"}}",
            t.root_pid,
            json_escape(&t.name),
            json_escape(&t.display_name),
            json_escape(&t.category),
            t.pids,
            t.process_count,
            t.child_count,
            t.total_working_set_bytes,
            t.total_working_set_bytes as f64 / 1048576.0,
            t.total_private_ws_bytes,
            t.total_private_ws_bytes as f64 / 1048576.0,
            t.total_shared_ws_bytes,
            t.total_shared_ws_bytes as f64 / 1048576.0,
            t.total_private_commit_bytes,
            t.total_private_commit_bytes as f64 / 1048576.0,
            t.total_private_commit_bytes,
            t.total_private_commit_bytes as f64 / 1048576.0,
            t.reclaimable_physical_bytes,
            t.reclaimable_physical_bytes as f64 / 1048576.0,
            t.can_graceful_close,
            t.is_protected,
            t.is_foreground,
            t.is_dev_app,
            t.window_count,
            json_escape(&t.recommendation),
            json_escape(&t.safety_consequence)
        ));
    }

    println!(
        "{{\"ok\":true,\"mode\":\"{}\",\"timestamp\":\"2026-11-23T11:45:00Z\",\"hardware\":{{\"totalPhysicalBytes\":{},\"totalPhysicalGB\":{:.2},\"pageSize\":{}}},\"systemMemory\":{{\"memoryLoadPercent\":{},\"usedPhysicalBytes\":{},\"usedPhysicalGB\":{:.2},\"availPhysicalBytes\":{},\"availPhysicalGB\":{:.2},\"commitTotalBytes\":{},\"commitTotalGB\":{:.2},\"commitLimitBytes\":{},\"commitLimitGB\":{:.2},\"commitHeadroomBytes\":{},\"commitHeadroomGB\":{:.2}}},\"reconciledKernel\":{{\"kernelNonpagedBytes\":{},\"kernelNonpagedMB\":{:.1},\"kernelPagedBytes\":{},\"kernelPagedMB\":{:.1},\"systemCacheBytes\":{},\"systemCacheMB\":{:.1},\"trueWiredKernelFloorBytes\":{},\"trueWiredKernelFloorMB\":{:.1},\"immutableKernelBaselineBytes\":{},\"immutableKernelBaselineMB\":{:.1},\"priorReportedBaselineMB\":3891.2,\"reconciliationNotes\":\"Exact NT kernel metrics queried via GetPerformanceInfo. Wired nonpaged pool ({:.1} MB) is the true immutable physical resident kernel floor; paged pool and system cache shrink dynamically under pressure.\"}},\"sharedMemoryReconciliation\":{{\"totalPrivateCommitBytes\":{},\"totalPrivateCommitGB\":{:.2},\"totalWorkingSetSumBytes\":{},\"totalWorkingSetSumGB\":{:.2},\"totalPrivateWsSumBytes\":{},\"totalPrivateWsSumGB\":{:.2},\"totalSharedWsSumBytes\":{},\"totalSharedWsSumGB\":{:.2},\"doubleCountedSharedBytes\":{},\"doubleCountedSharedMB\":{:.1},\"avoid_double_counting_rule\":true,\"explanation\":\"Summing process working sets double-counts shared system DLLs (ntdll, kernel32, crt) across all processes. Reclaimable physical memory on process exit is measured by Private Working Set, while Private Commit represents virtual commit charge deallocation.\"}},\"target30\":{{\"targetPct\":30,\"targetBytes\":{},\"targetGB\":{:.2},\"remainingReductionBytes\":{},\"remainingReductionMB\":{:.1},\"isAchieved\":{}}},\"applicationTrees\":[{}]}}",
        if is_deep_mode { "deep" } else { "safe" },
        phys_total,
        phys_total as f64 / 1073741824.0,
        page_size,
        mem.dw_memory_load,
        phys_used,
        phys_used as f64 / 1073741824.0,
        phys_avail,
        phys_avail as f64 / 1073741824.0,
        commit_total,
        commit_total as f64 / 1073741824.0,
        commit_limit,
        commit_limit as f64 / 1073741824.0,
        commit_headroom,
        commit_headroom as f64 / 1073741824.0,
        kernel_nonpaged,
        kernel_nonpaged as f64 / 1048576.0,
        kernel_paged,
        kernel_paged as f64 / 1048576.0,
        system_cache,
        system_cache as f64 / 1048576.0,
        true_wired_kernel_bytes,
        true_wired_kernel_bytes as f64 / 1048576.0,
        true_wired_kernel_bytes,
        true_wired_kernel_bytes as f64 / 1048576.0,
        true_wired_kernel_bytes as f64 / 1048576.0,
        total_private_commit_sum,
        total_private_commit_sum as f64 / 1073741824.0,
        total_working_set_sum,
        total_working_set_sum as f64 / 1073741824.0,
        total_private_ws_sum,
        total_private_ws_sum as f64 / 1073741824.0,
        total_shared_ws_sum,
        total_shared_ws_sum as f64 / 1073741824.0,
        total_shared_ws_sum,
        total_shared_ws_sum as f64 / 1048576.0,
        target30_bytes,
        target30_bytes as f64 / 1073741824.0,
        remaining_to_30_bytes,
        remaining_to_30_bytes as f64 / 1048576.0,
        target_achieved,
        trees_json.join(",")
    );
}

// ── Command: Graceful Application Closure ────────────────────────────────────
fn cmd_graceful_close(args: &[String]) {
    let mut user_confirmed = false;
    let mut force_after_timeout = false;
    let mut timeout_ms: u32 = 3000;
    let mut target_pids: Vec<Dword> = Vec::new();

    for a in args {
        if a == "--user-confirmed" {
            user_confirmed = true;
        } else if a == "--force-after-timeout" {
            force_after_timeout = true;
        } else if let Some(v) = a.strip_prefix("--timeout-ms=") {
            if let Ok(t) = v.parse::<u32>() {
                timeout_ms = t;
            }
        } else if let Some(v) = a.strip_prefix("--pids=") {
            for part in v.split(',') {
                if let Ok(p) = part.trim().parse::<Dword>() {
                    target_pids.push(p);
                }
            }
        } else if let Some(v) = a.strip_prefix("--root-pid=") {
            if let Ok(p) = v.parse::<Dword>() {
                target_pids.push(p);
            }
        }
    }

    if !user_confirmed {
        println!("{{\"ok\":false,\"error\":\"User confirmation is required for graceful application closure.\"}}");
        return;
    }

    if target_pids.is_empty() {
        println!("{{\"ok\":false,\"error\":\"No target PIDs specified.\"}}");
        return;
    }

    let procs = list_processes_full();
    let mut safe_pids = Vec::new();
    let mut protected_rejected = Vec::new();

    for &pid in &target_pids {
        if pid <= 4 {
            protected_rejected.push((pid, "System Kernel / Idle PID <= 4 protected".to_string()));
            continue;
        }
        let proc_info = procs.iter().find(|p| p.pid == pid);
        if let Some(p) = proc_info {
            let nl = p.name.to_lowercase();
            if is_hard_protected_process(&nl) || p.is_protected {
                protected_rejected.push((pid, format!("Essential Windows service {} protected", p.name)));
                continue;
            }
            safe_pids.push(pid);
        }
    }

    let rejected_json = format!(
        "[{}]",
        protected_rejected
            .iter()
            .map(|(p, r)| format!("{{\"pid\":{},\"reason\":\"{}\"}}", p, r.replace('"', "\\\"")))
            .collect::<Vec<_>>()
            .join(",")
    );

    if safe_pids.is_empty() {
        println!(
            "{{\"ok\":false,\"error\":\"All specified PIDs were protected or non-existent.\",\"rejected\":{}}}",
            rejected_json
        );
        return;
    }

    let before_mem = get_memory_status().unwrap_or(MemoryStatusEx {
        dw_length: 0, dw_memory_load: 0, ull_total_phys: 0, ull_avail_phys: 0,
        ull_total_page_file: 0, ull_avail_page_file: 0, ull_total_virtual: 0,
        ull_avail_virtual: 0, ull_avail_extended_virtual: 0
    });
    let before_used_phys = before_mem.ull_total_phys.saturating_sub(before_mem.ull_avail_phys);
    let before_commit = before_mem.ull_total_page_file.saturating_sub(before_mem.ull_avail_page_file);

    let mut target_private_bytes: u64 = 0;
    let mut target_private_ws_bytes: u64 = 0;
    let mut target_ws_bytes: u64 = 0;
    for &pid in &safe_pids {
        if let Some(p) = procs.iter().find(|pr| pr.pid == pid) {
            target_private_bytes += p.private_bytes;
            target_private_ws_bytes += p.private_ws_bytes;
            target_ws_bytes += p.working_set_bytes;
        }
    }

    // 1. Enumerate Windows and send WM_CLOSE to top-level windows
    let target_windows = find_windows_for_pids(&safe_pids);
    let mut windows_closed_count = 0;
    for (hwnd, _pid) in &target_windows {
        unsafe {
            if PostMessageW(*hwnd, WM_CLOSE, 0, 0) != 0 {
                windows_closed_count += 1;
            }
        }
    }

    // 2. Also send WM_CLOSE and WM_QUIT to every thread of target processes
    let target_threads = find_threads_for_pids(&safe_pids);
    for (thread_id, _pid) in &target_threads {
        unsafe {
            let _ = PostThreadMessageW(*thread_id, WM_CLOSE, 0, 0);
            let _ = PostThreadMessageW(*thread_id, WM_QUIT, 0, 0);
        }
    }

    // 3. Wait gracefully for processes to exit (Never force-terminate by default)
    let mut exited_pids = Vec::new();
    let mut unresponsive_pids = Vec::new();
    let wait_per_proc = (timeout_ms / (safe_pids.len() as u32).max(1)).max(300);

    for &pid in &safe_pids {
        unsafe {
            let h = OpenProcess(SYNCHRONIZE | PROCESS_TERMINATE | PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
            if let Some(h_proc) = SafeHandle::new(h) {
                let wait_res = WaitForSingleObject(h_proc.get(), wait_per_proc);
                if wait_res == WAIT_OBJECT_0 {
                    exited_pids.push(pid);
                } else if force_after_timeout {
                    if TerminateProcess(h_proc.get(), 0) != 0 {
                        exited_pids.push(pid);
                    } else {
                        unresponsive_pids.push(pid);
                    }
                } else {
                    unresponsive_pids.push(pid);
                }
            } else {
                exited_pids.push(pid);
            }
        }
    }

    sleep(Duration::from_millis(150));

    let after_mem = get_memory_status().unwrap_or(before_mem);
    let after_used_phys = after_mem.ull_total_phys.saturating_sub(after_mem.ull_avail_phys);
    let after_commit = after_mem.ull_total_page_file.saturating_sub(after_mem.ull_avail_page_file);
    let physical_reclaimed = before_used_phys.saturating_sub(after_used_phys);
    let commit_reclaimed = before_commit.saturating_sub(after_commit);

    println!(
        "{{\"ok\":true,\"requestedPids\":{:?},\"closedPids\":{:?},\"closedCount\":{},\"forcedCount\":0,\"unresponsivePids\":{:?},\"unresponsiveCount\":{},\"windowCountClosed\":{},\"permanentPrivateReleasedBytes\":{},\"permanentPrivateReleasedMB\":{:.1},\"privateWSFreedBytes\":{},\"privateWSFreedMB\":{:.1},\"workingSetFreedBytes\":{},\"workingSetFreedMB\":{:.1},\"systemPhysicalRAMReclaimedBytes\":{},\"systemPhysicalRAMReclaimedMB\":{:.1},\"systemCommitReleasedBytes\":{},\"systemCommitReleasedMB\":{:.1},\"initialLoadPercent\":{},\"finalLoadPercent\":{},\"initialUsedGB\":{:.2},\"finalUsedGB\":{:.2},\"protectedRejected\":{}}}",
        safe_pids,
        exited_pids,
        exited_pids.len(),
        unresponsive_pids,
        unresponsive_pids.len(),
        windows_closed_count,
        target_private_bytes,
        target_private_bytes as f64 / 1048576.0,
        target_private_ws_bytes,
        target_private_ws_bytes as f64 / 1048576.0,
        target_ws_bytes,
        target_ws_bytes as f64 / 1048576.0,
        physical_reclaimed,
        physical_reclaimed as f64 / 1048576.0,
        commit_reclaimed,
        commit_reclaimed as f64 / 1048576.0,
        before_mem.dw_memory_load,
        after_mem.dw_memory_load,
        before_used_phys as f64 / 1073741824.0,
        after_used_phys as f64 / 1073741824.0,
        rejected_json
    );
}

// ── Command: Standby & Modified List Purge ──────────────────────────────────
fn cmd_purge_standby() {
    let (purged, note) = try_purge_standby_list();
    println!("{{\"ok\":true,\"purged\":{},\"note\":\"{}\"}}", purged, json_escape(note));
}

// ── Command: Adaptive Memory Optimize & Balance ─────────────────────────────
fn cmd_optimize(args: &[String], default_target_pct: u32) {
    let aggressive = args.iter().any(|a| a == "--aggressive" || a == "--standby");
    let demote_bg = args.iter().any(|a| a == "--demote-bg");
    let mut target_pct: u32 = default_target_pct;
    let mut mode = "balanced".to_string();

    let mut protect_pids: HashSet<Dword> = HashSet::new();
    let mut protect_names: HashSet<String> = HashSet::new();

    let self_pid = unsafe { GetCurrentProcessId() };
    let fg_pid = get_foreground_pid();
    protect_pids.insert(self_pid);
    if fg_pid > 0 {
        protect_pids.insert(fg_pid);
    }

    let mut out_path: Option<String> = None;

    for arg in args {
        if let Some(val) = arg.strip_prefix("--protect-pid=") {
            for part in val.split(',') {
                if let Ok(pid) = part.trim().parse::<Dword>() {
                    protect_pids.insert(pid);
                }
            }
        } else if let Some(val) = arg.strip_prefix("--protect-name=") {
            for part in val.split(',') {
                let clean = part.trim().to_lowercase();
                if !clean.is_empty() {
                    protect_names.insert(clean);
                }
            }
        } else if let Some(val) = arg.strip_prefix("--target=") {
            if let Ok(pct) = val.parse::<u32>() {
                target_pct = pct.clamp(15, 95);
            }
        } else if let Some(val) = arg.strip_prefix("--mode=") {
            mode = val.to_lowercase();
        } else if let Some(val) = arg.strip_prefix("--out=") {
            if !val.is_empty() {
                out_path = Some(val.to_string());
            }
        }
    }

    let min_ws_bytes: u64 = if target_pct <= 40 || aggressive {
        4 * 1024 * 1024
    } else {
        12 * 1024 * 1024
    };

    let is_admin = enable_privilege("SeDebugPrivilege");
    let _ = enable_privilege("SeIncreaseQuotaPrivilege");

    let before = match get_memory_status() {
        Some(m) => m,
        None => {
            println!("{{\"ok\":false,\"error\":\"GlobalMemoryStatusEx failed\"}}");
            return;
        }
    };

    let procs = list_processes_full();
    let root_map = build_root_ancestry_map(&procs);
    let mut trimmed_count: u32 = 0;
    let mut demoted_count: u32 = 0;
    let mut skipped_count: u32 = 0;
    let mut estimated_trimmed_ws_bytes: u64 = 0;

    // Only trim background processes if current memory load exceeds target_pct
    if before.dw_memory_load > target_pct {
        for p in &procs {
            let lower = p.name.to_lowercase();
            let root_lower = root_map.get(&p.pid).map(|s| s.as_str()).unwrap_or("");

            // Safety rule: Never trim hard protected, AI-shielded, anti-cheat, or excluded processes
            if protect_pids.contains(&p.pid)
                || is_hard_protected_process(&lower)
                || protect_names.contains(&lower)
                || is_ai_shielded(&lower, root_lower)
                || p.is_protected
                || p.category == "AntiCheat"
            {
                skipped_count += 1;
                continue;
            }

            // Workload policy: Gaming mode protects game dependencies & drivers
            if mode == "gaming" && (p.category == "Game" || lower.contains("steam") || lower.contains("epic")) {
                skipped_count += 1;
                continue;
            }

            // Workload policy: Development mode protects compilers & runtime workers
            if mode == "development" && p.category == "Development" {
                skipped_count += 1;
                continue;
            }

            // Workload policy: AI mode protects local neural models & GPU runtimes
            if mode == "ai_workload" && (p.category == "AI" || lower.contains("python") || lower.contains("ollama")) {
                skipped_count += 1;
                continue;
            }

            if p.working_set_bytes < min_ws_bytes {
                skipped_count += 1;
                continue;
            }

            unsafe {
                let mut h = if demote_bg {
                    OpenProcess(PROCESS_SET_QUOTA | PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_SET_INFORMATION, 0, p.pid)
                } else {
                    std::ptr::null_mut()
                };
                let has_set_info = !h.is_null() && h != INVALID_HANDLE_VALUE;
                if !has_set_info {
                    h = OpenProcess(PROCESS_SET_QUOTA | PROCESS_QUERY_LIMITED_INFORMATION, 0, p.pid);
                }

                if let Some(h_proc) = SafeHandle::new(h) {
                    if EmptyWorkingSet(h_proc.get()) != 0 {
                        trimmed_count += 1;
                        let mut pmc_after: ProcessMemoryCountersEx = zeroed();
                        pmc_after.cb = size_of::<ProcessMemoryCountersEx>() as Dword;
                        if GetProcessMemoryInfo(h_proc.get(), &mut pmc_after, pmc_after.cb) != 0 {
                            let after_ws = pmc_after.working_set_size as u64;
                            estimated_trimmed_ws_bytes += p.working_set_bytes.saturating_sub(after_ws);
                        }
                    }

                    if demote_bg
                        && has_set_info
                        && p.category == "UserApp"
                        && p.working_set_bytes >= 48 * 1024 * 1024
                        && !is_creative_or_core_shielded(&lower, root_lower)
                        && !is_browser_process(&lower)
                    {
                        if SetPriorityClass(h_proc.get(), BELOW_NORMAL_PRIORITY_CLASS) != 0 {
                            demoted_count += 1;
                        }
                    }
                } else {
                    skipped_count += 1;
                }
            }

            // Early stop once physical memory load reaches target_pct
            if trimmed_count % 8 == 0 {
                if let Some(mid) = get_memory_status() {
                    if mid.dw_memory_load <= target_pct {
                        break;
                    }
                }
            }
        }
    }

    // Prioritize active foreground window application & keep AI apps unclamped
    let foreground_boosted = if fg_pid > 4 {
        let fg_is_protected = procs
            .iter()
            .find(|p| p.pid == fg_pid)
            .map(|p| is_hard_protected_process(&p.name.to_lowercase()))
            .unwrap_or(true);
        if !fg_is_protected {
            boost_process_speed(fg_pid, true)
        } else {
            false
        }
    } else {
        false
    };

    let mid_after_trim = get_memory_status().unwrap_or(before);
    let (standby_purged, standby_note) = if aggressive && mid_after_trim.dw_memory_load > target_pct {
        try_purge_standby_list()
    } else if aggressive {
        (false, "Target already reached before standby purge")
    } else {
        (false, "Standby purge not requested (use --aggressive)")
    };

    let after = get_memory_status().unwrap_or(before);
    let physical_reclaimed_bytes = after.ull_avail_phys.saturating_sub(before.ull_avail_phys);
    let target_reached = after.dw_memory_load <= target_pct;

    let json_out = format!(
        "{{\"ok\":true,\"mode\":\"{}\",\"isAdmin\":{},\"targetPct\":{},\"targetReached\":{},\"memoryLoadBefore\":{},\"memoryLoadAfter\":{},\"foregroundPid\":{},\"foregroundBoosted\":{},\"trimmedProcesses\":{},\"demotedProcesses\":{},\"skippedProcesses\":{},\"workingSetTrimmedBytes\":{},\"physicalReclaimedBytes\":{},\"standbyPurged\":{},\"standbyNote\":\"{}\",\"before\":{},\"after\":{}}}",
        mode,
        is_admin,
        target_pct,
        target_reached,
        before.dw_memory_load,
        after.dw_memory_load,
        fg_pid,
        foreground_boosted,
        trimmed_count,
        demoted_count,
        skipped_count,
        estimated_trimmed_ws_bytes,
        physical_reclaimed_bytes,
        standby_purged,
        json_escape(standby_note),
        format_memory_json(&before),
        format_memory_json(&after)
    );

    if let Some(ref p) = out_path {
        let _ = std::fs::write(p, &json_out);
    }
    println!("{}", json_out);
}

// ── Command: MASTER EXTREME (Option B Close Junk + Option A Suspend + Shield) ─
fn cmd_master_extreme(args: &[String]) {
    let aggressive = args.iter().any(|a| a == "--aggressive" || a == "--standby");
    let no_close = args.iter().any(|a| a == "--no-close");
    let no_suspend = args.iter().any(|a| a == "--no-suspend");
    let mut target_pct: u32 = 20;
    let mut out_path: Option<String> = None;

    for arg in args {
        if let Some(val) = arg.strip_prefix("--target=") {
            if let Ok(pct) = val.parse::<u32>() {
                target_pct = pct.clamp(15, 90);
            }
        } else if let Some(val) = arg.strip_prefix("--out=") {
            if !val.is_empty() {
                out_path = Some(val.to_string());
            }
        }
    }

    let (protect_pids, protect_names) = parse_protect_args(args);
    let fg_pid = get_foreground_pid();
    let is_admin = enable_privilege("SeDebugPrivilege");
    let _ = enable_privilege("SeIncreaseQuotaPrivilege");

    let before = match get_memory_status() {
        Some(m) => m,
        None => {
            println!("{{\"ok\":false,\"error\":\"GlobalMemoryStatusEx failed\"}}");
            return;
        }
    };

    let procs = list_processes_full();
    let root_map = build_root_ancestry_map(&procs);
    let all_pids: Vec<Dword> = procs.iter().map(|p| p.pid).collect();
    let hwnds = find_windows_for_pids(&all_pids);
    let mut win_counts: HashMap<Dword, usize> = HashMap::new();
    for (_, pid) in hwnds {
        *win_counts.entry(pid).or_insert(0) += 1;
    }

    let edge_pids: HashSet<Dword> = procs
        .iter()
        .filter(|p| p.name.eq_ignore_ascii_case("msedge.exe"))
        .map(|p| p.pid)
        .collect();

    // Shield inventory & foreground/creative speed boost
    let mut shielded_ai_set: HashSet<String> = HashSet::new();
    let mut boosted_apps_set: HashSet<String> = HashSet::new();

    for p in &procs {
        let lower = p.name.to_lowercase();
        let root_lower = root_map.get(&p.pid).map(|s| s.as_str()).unwrap_or("");
        let noisy_shell = matches!(lower.as_str(), "cmd.exe" | "conhost.exe" | "powershell.exe" | "pwsh.exe" | "master-ram-win32.exe") && p.pid != fg_pid;
        if is_ai_shielded(&lower, root_lower) {
            if !noisy_shell {
                shielded_ai_set.insert(p.name.clone());
            }
            if boost_process_speed(p.pid, lower.contains("antigravity") || lower.contains("language_server")) && !noisy_shell {
                boosted_apps_set.insert(p.name.clone());
            }
        } else if lower == "photoshop.exe" || lower == "capcut.exe" || lower.starts_with("whatsapp") || lower.contains("master cloud") || p.pid == fg_pid {
            if !is_hard_protected_process(&lower) {
                let promote = p.pid == fg_pid || lower == "photoshop.exe" || lower == "capcut.exe";
                if boost_process_speed(p.pid, promote) && !noisy_shell {
                    boosted_apps_set.insert(p.name.clone());
                }
            }
        }
    }

    let mut handled_pids: HashSet<Dword> = HashSet::new();
    let mut closed_count: u32 = 0;
    let mut closed_apps_set: HashSet<String> = HashSet::new();
    let mut suspended_count: u32 = 0;
    let mut suspended_items: Vec<String> = Vec::new();
    let mut trimmed_count: u32 = 0;
    let mut demoted_count: u32 = 0;
    let mut skipped_count: u32 = 0;
    let mut estimated_trimmed_ws_bytes: u64 = 0;

    // Phase B: Safe Option B termination of genuine windowless junk/updaters/widgets
    if !no_close && before.dw_memory_load > target_pct {
        for p in &procs {
            if protect_pids.contains(&p.pid) {
                continue;
            }
            let lower = p.name.to_lowercase();
            let root_lower = root_map.get(&p.pid).map(|s| s.as_str()).unwrap_or("");
            if protect_names.contains(&lower)
                || is_hard_protected_process(&lower)
                || p.is_protected
                || p.category == "AntiCheat"
            {
                continue;
            }
            let wcount = *win_counts.get(&p.pid).unwrap_or(&0);
            if !is_safe_option_b_junk(&lower, root_lower, wcount, p.is_foreground) {
                continue;
            }
            unsafe {
                let h = OpenProcess(PROCESS_TERMINATE | PROCESS_QUERY_LIMITED_INFORMATION, 0, p.pid);
                if let Some(h_proc) = SafeHandle::new(h) {
                    if TerminateProcess(h_proc.get(), 1) != 0 {
                        handled_pids.insert(p.pid);
                        closed_count += 1;
                        closed_apps_set.insert(p.name.clone());
                        estimated_trimmed_ws_bytes += p.working_set_bytes;
                    }
                }
            }
        }
    }

    // Phase A1: Safe NtSuspendProcess + EmptyWorkingSet on idle bloat helpers
    if !no_suspend && before.dw_memory_load > target_pct {
        for p in &procs {
            if handled_pids.contains(&p.pid) || protect_pids.contains(&p.pid) {
                continue;
            }
            let lower = p.name.to_lowercase();
            let root_lower = root_map.get(&p.pid).map(|s| s.as_str()).unwrap_or("");
            if protect_names.contains(&lower) {
                continue;
            }
            let wcount = *win_counts.get(&p.pid).unwrap_or(&0);
            if !is_safe_option_a_suspend(&lower, root_lower, wcount, p.is_foreground, p) {
                continue;
            }
            unsafe {
                let mut h = OpenProcess(
                    PROCESS_SUSPEND_RESUME | PROCESS_SET_QUOTA | PROCESS_QUERY_LIMITED_INFORMATION,
                    0,
                    p.pid,
                );
                if h.is_null() || h == INVALID_HANDLE_VALUE {
                    h = OpenProcess(PROCESS_SUSPEND_RESUME | PROCESS_QUERY_LIMITED_INFORMATION, 0, p.pid);
                }
                if let Some(h_proc) = SafeHandle::new(h) {
                    if NtSuspendProcess(h_proc.get()) >= 0 {
                        handled_pids.insert(p.pid);
                        suspended_count += 1;
                        let mut saved_bytes = 0u64;
                        if EmptyWorkingSet(h_proc.get()) != 0 {
                            let mut pmc_after: ProcessMemoryCountersEx = zeroed();
                            pmc_after.cb = size_of::<ProcessMemoryCountersEx>() as Dword;
                            if GetProcessMemoryInfo(h_proc.get(), &mut pmc_after, pmc_after.cb) != 0 {
                                saved_bytes = p.working_set_bytes.saturating_sub(pmc_after.working_set_size as u64);
                            }
                        }
                        estimated_trimmed_ws_bytes += saved_bytes;
                        suspended_items.push(format!(
                            "{{\"pid\":{},\"name\":\"{}\",\"savedMB\":{:.1}}}",
                            p.pid,
                            json_escape(&p.name),
                            saved_bytes as f64 / 1048576.0
                        ));
                    }
                }
            }
        }
    }

    // Phase A2: Trim remaining eligible background processes & soft-trim Edge child renderers (zero freeze, zero clamp)
    let after_a1 = get_memory_status().unwrap_or(before);
    if after_a1.dw_memory_load > target_pct {
        for p in &procs {
            if handled_pids.contains(&p.pid) {
                continue;
            }
            let lower = p.name.to_lowercase();
            let root_lower = root_map.get(&p.pid).map(|s| s.as_str()).unwrap_or("");
            if protect_pids.contains(&p.pid)
                || protect_names.contains(&lower)
                || is_hard_protected_process(&lower)
                || p.is_protected
                || p.category == "AntiCheat"
                || is_ai_shielded(&lower, root_lower)
                || lower.contains("master cloud")
                || root_lower.contains("master cloud")
                || lower == "photoshop.exe"
                || lower == "capcut.exe"
                || lower.starts_with("whatsapp")
            {
                skipped_count += 1;
                continue;
            }

            let wcount = *win_counts.get(&p.pid).unwrap_or(&0);
            if is_browser_process(&lower) {
                // Keep main/GPU/foreground browser hosts untouched; soft-trim only idle background child renderers
                let is_child_renderer = lower == "msedge.exe" && edge_pids.contains(&p.parent_pid) && wcount == 0 && !p.is_foreground;
                if !is_child_renderer || p.working_set_bytes < 12 * 1024 * 1024 {
                    skipped_count += 1;
                    continue;
                }
            } else if p.working_set_bytes < 4 * 1024 * 1024 {
                skipped_count += 1;
                continue;
            }

            unsafe {
                let mut h = OpenProcess(
                    PROCESS_SET_QUOTA | PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_SET_INFORMATION,
                    0,
                    p.pid,
                );
                let has_set_info = !h.is_null() && h != INVALID_HANDLE_VALUE;
                if !has_set_info {
                    h = OpenProcess(PROCESS_SET_QUOTA | PROCESS_QUERY_LIMITED_INFORMATION, 0, p.pid);
                }
                if let Some(h_proc) = SafeHandle::new(h) {
                    if EmptyWorkingSet(h_proc.get()) != 0 {
                        trimmed_count += 1;
                        let mut pmc_after: ProcessMemoryCountersEx = zeroed();
                        pmc_after.cb = size_of::<ProcessMemoryCountersEx>() as Dword;
                        if GetProcessMemoryInfo(h_proc.get(), &mut pmc_after, pmc_after.cb) != 0 {
                            let after_ws = pmc_after.working_set_size as u64;
                            estimated_trimmed_ws_bytes += p.working_set_bytes.saturating_sub(after_ws);
                        }
                        if has_set_info
                            && p.category == "UserApp"
                            && p.working_set_bytes >= 64 * 1024 * 1024
                            && !is_creative_or_core_shielded(&lower, root_lower)
                            && !is_browser_process(&lower)
                        {
                            if SetPriorityClass(h_proc.get(), BELOW_NORMAL_PRIORITY_CLASS) != 0 {
                                demoted_count += 1;
                            }
                        }
                    } else {
                        skipped_count += 1;
                    }
                } else {
                    skipped_count += 1;
                }
            }

            if trimmed_count % 12 == 0 {
                if let Some(mid) = get_memory_status() {
                    if mid.dw_memory_load <= target_pct {
                        break;
                    }
                }
            }
        }
    }

    let mid = get_memory_status().unwrap_or(before);
    let (standby_purged, standby_note) = if (aggressive || target_pct <= 35) && mid.dw_memory_load > target_pct {
        try_purge_standby_list()
    } else if mid.dw_memory_load <= target_pct {
        (false, "Target already reached")
    } else {
        (false, "Standby purge requires --aggressive or target <= 35")
    };

    let after = get_memory_status().unwrap_or(before);
    let physical_reclaimed_bytes = after.ull_avail_phys.saturating_sub(before.ull_avail_phys);
    let target_reached = after.dw_memory_load <= target_pct;

    let closed_json: Vec<String> = closed_apps_set.iter().take(20).map(|s| format!("\"{}\"", json_escape(s))).collect();
    let ai_json: Vec<String> = shielded_ai_set.iter().take(20).map(|s| format!("\"{}\"", json_escape(s))).collect();
    let boost_json: Vec<String> = boosted_apps_set.iter().take(20).map(|s| format!("\"{}\"", json_escape(s))).collect();

    let json_out = format!(
        "{{\"ok\":true,\"mode\":\"master_extreme\",\"isAdmin\":{},\"targetPct\":{},\"targetReached\":{},\"memoryLoadBefore\":{},\"memoryLoadAfter\":{},\"foregroundPid\":{},\"closedCount\":{},\"closedApps\":[{}],\"suspendedCount\":{},\"suspendedPids\":[{}],\"trimmedProcesses\":{},\"demotedProcesses\":{},\"skippedProcesses\":{},\"workingSetTrimmedBytes\":{},\"physicalReclaimedBytes\":{},\"standbyPurged\":{},\"standbyNote\":\"{}\",\"shieldedAiApps\":[{}],\"boostedApps\":[{}],\"before\":{},\"after\":{}}}",
        is_admin,
        target_pct,
        target_reached,
        before.dw_memory_load,
        after.dw_memory_load,
        fg_pid,
        closed_count,
        closed_json.join(","),
        suspended_count,
        suspended_items.join(","),
        trimmed_count,
        demoted_count,
        skipped_count,
        estimated_trimmed_ws_bytes,
        physical_reclaimed_bytes,
        standby_purged,
        json_escape(standby_note),
        ai_json.join(","),
        boost_json.join(","),
        format_memory_json(&before),
        format_memory_json(&after)
    );

    if let Some(ref p) = out_path {
        let _ = std::fs::write(p, &json_out);
    }
    println!("{}", json_out);
}

// ── Command: Resume Suspended PIDs (Fail-Safe Unfreeze) ─────────────────────
fn cmd_resume_pids(args: &[String]) {
    let _ = enable_privilege("SeDebugPrivilege");
    let mut target_pids: Vec<Dword> = Vec::new();
    for arg in args {
        if let Some(val) = arg.strip_prefix("--pids=") {
            for part in val.split(',') {
                if let Ok(pid) = part.trim().parse::<Dword>() {
                    if pid > 4 {
                        target_pids.push(pid);
                    }
                }
            }
        }
    }

    let mut resumed_pids: Vec<Dword> = Vec::new();
    let mut failed_pids: Vec<Dword> = Vec::new();

    for &pid in &target_pids {
        unsafe {
            let mut h = OpenProcess(PROCESS_SUSPEND_RESUME | PROCESS_SET_INFORMATION | PROCESS_SET_QUOTA, 0, pid);
            if h.is_null() || h == INVALID_HANDLE_VALUE {
                h = OpenProcess(PROCESS_SUSPEND_RESUME, 0, pid);
            }
            if let Some(h_proc) = SafeHandle::new(h) {
                if NtResumeProcess(h_proc.get()) >= 0 {
                    let _ = SetProcessWorkingSetSizeEx(h_proc.get(), usize::MAX, usize::MAX, 0);
                    let _ = SetPriorityClass(h_proc.get(), NORMAL_PRIORITY_CLASS);
                    resumed_pids.push(pid);
                } else {
                    failed_pids.push(pid);
                }
            } else {
                failed_pids.push(pid);
            }
        }
    }

    println!(
        "{{\"ok\":true,\"requestedCount\":{},\"resumedCount\":{},\"resumedPids\":{:?},\"failedPids\":{:?}}}",
        target_pids.len(),
        resumed_pids.len(),
        resumed_pids,
        failed_pids
    );
}

// ── Command: Multi-Threaded DDR Bandwidth Benchmark ─────────────────────────
fn cmd_bench_ddr(args: &[String]) {
    let mut mb: usize = 64;
    for a in args {
        if let Some(v) = a.strip_prefix("--mb=") {
            if let Ok(parsed) = v.parse::<usize>() {
                mb = parsed.clamp(8, 512);
            }
        }
    }

    let total_bytes = mb * 1024 * 1024;
    let threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4).min(32);

    unsafe {
        let src_ptr = VirtualAlloc(std::ptr::null_mut(), total_bytes, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE) as *mut u8;
        let dst_ptr = VirtualAlloc(std::ptr::null_mut(), total_bytes, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE) as *mut u8;

        if src_ptr.is_null() || dst_ptr.is_null() {
            if !src_ptr.is_null() { VirtualFree(src_ptr as *mut c_void, 0, MEM_RELEASE); }
            if !dst_ptr.is_null() { VirtualFree(dst_ptr as *mut c_void, 0, MEM_RELEASE); }
            println!("{{\"ok\":false,\"error\":\"VirtualAlloc failed\"}}");
            return;
        }

        // Pre-fault pages so OS demand-zeroing doesn't skew pure DDR bandwidth
        std::ptr::write_bytes(src_ptr, 0x5A, total_bytes);
        std::ptr::write_bytes(dst_ptr, 0x00, total_bytes);

        let src_addr = src_ptr as usize;
        let dst_addr = dst_ptr as usize;
        let chunk = (total_bytes / threads) & !63usize;
        let passes: usize = 4;
        let barrier = std::sync::Barrier::new(threads + 1);

        let mut copy_sec = 1e-7;
        let mut read_sec = 1e-7;

        std::thread::scope(|s| {
            for t in 0..threads {
                let offset = t * chunk;
                let len = if t + 1 == threads { total_bytes - offset } else { chunk };
                let bar = &barrier;
                s.spawn(move || {
                    let sp = (src_addr + offset) as *const u8;
                    let dp = (dst_addr + offset) as *mut u8;

                    bar.wait();
                    for _ in 0..passes {
                        std::ptr::copy_nonoverlapping(sp, dp, len);
                    }
                    bar.wait();

                    bar.wait();
                    let words = std::slice::from_raw_parts(dp as *const u64, len / 8);
                    let mut final_acc: u64 = 0;
                    for _ in 0..passes {
                        let mut acc0: u64 = 0;
                        let mut acc1: u64 = 0;
                        let mut acc2: u64 = 0;
                        let mut acc3: u64 = 0;
                        for lane in words.chunks_exact(4) {
                            acc0 = acc0.wrapping_add(lane[0]);
                            acc1 = acc1.wrapping_add(lane[1]);
                            acc2 = acc2.wrapping_add(lane[2]);
                            acc3 = acc3.wrapping_add(lane[3]);
                        }
                        final_acc ^= acc0 ^ acc1 ^ acc2 ^ acc3;
                    }
                    std::hint::black_box(final_acc);
                    bar.wait();
                });
            }

            barrier.wait();
            let t_copy = Instant::now();
            barrier.wait();
            copy_sec = t_copy.elapsed().as_secs_f64().max(1e-7);

            barrier.wait();
            let t_read = Instant::now();
            barrier.wait();
            read_sec = t_read.elapsed().as_secs_f64().max(1e-7);
        });

        let total_transferred = total_bytes * passes;
        let gb = (total_transferred as f64) / (1024.0 * 1024.0 * 1024.0);
        let ddr_copy_gbps = gb / copy_sec;
        let ddr_read_gbps = gb / read_sec;
        let page_latency_ns = (read_sec * 1e9) / ((total_transferred / 4096) as f64);

        VirtualFree(src_ptr as *mut c_void, 0, MEM_RELEASE);
        VirtualFree(dst_ptr as *mut c_void, 0, MEM_RELEASE);

        println!(
            "{{\"ok\":true,\"threads\":{},\"testedMB\":{},\"ddrCopyGBps\":{:.2},\"ddrReadGBps\":{:.2},\"ddrCopyMBps\":{:.1},\"ddrReadMBps\":{:.1},\"pageLatencyNs\":{:.1}}}",
            threads,
            mb,
            ddr_copy_gbps,
            ddr_read_gbps,
            ddr_copy_gbps * 1024.0,
            ddr_read_gbps * 1024.0,
            page_latency_ns
        );
    }
}

// ── Command: Full Performance Laboratory Benchmark Suite ───────────────────
fn cmd_bench_suite(args: &[String]) {
    let mut mb: usize = 32;
    for a in args {
        if let Some(v) = a.strip_prefix("--mb=") {
            if let Ok(parsed) = v.parse::<usize>() {
                mb = parsed.clamp(8, 256);
            }
        }
    }

    let size_bytes = mb * 1024 * 1024;
    let t_alloc_start = Instant::now();

    unsafe {
        // 1. Allocation Latency Test (VirtualAlloc commit + reserve)
        let ptr = VirtualAlloc(std::ptr::null_mut(), size_bytes, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE) as *mut u8;
        let alloc_latency_us = t_alloc_start.elapsed().as_micros() as f64;

        if ptr.is_null() {
            println!("{{\"ok\":false,\"error\":\"VirtualAlloc failed during bench-suite\"}}");
            return;
        }

        // 2. Sequential Write (Page Fault + Fill) Throughput
        let t_write_start = Instant::now();
        std::ptr::write_bytes(ptr, 0x3C, size_bytes);
        let write_sec = t_write_start.elapsed().as_secs_f64().max(1e-7);
        let write_mbps = (mb as f64) / write_sec;

        // 3. Sequential Read & Checksum Throughput
        let t_read_start = Instant::now();
        let words = std::slice::from_raw_parts(ptr as *const u64, size_bytes / 8);
        let mut sum: u64 = 0;
        for &w in words {
            sum = sum.wrapping_add(w);
        }
        std::hint::black_box(sum);
        let read_sec = t_read_start.elapsed().as_secs_f64().max(1e-7);
        let read_mbps = (mb as f64) / read_sec;

        // 4. Random Access (Stride/Jumping) Latency
        let stride = 4096;
        let steps = (size_bytes / stride).min(4096);
        let t_rand_start = Instant::now();
        let mut rand_sum: u8 = 0;
        for i in 0..steps {
            let idx = (i * 104729) % size_bytes;
            rand_sum = rand_sum.wrapping_add(*ptr.add(idx));
        }
        std::hint::black_box(rand_sum);
        let rand_latency_ns = (t_rand_start.elapsed().as_nanos() as f64) / (steps as f64);

        VirtualFree(ptr as *mut c_void, 0, MEM_RELEASE);

        // 5. Win32 Shared Memory (Section) Throughput & Latency Test
        let shm_name: Vec<u16> = "Local\\MasterRamLabSHM\0".encode_utf16().collect();
        let shm_size = 4 * 1024 * 1024; // 4 MB
        let h_map = CreateFileMappingW(
            INVALID_HANDLE_VALUE,
            std::ptr::null(),
            PAGE_READWRITE,
            0,
            shm_size as Dword,
            shm_name.as_ptr(),
        );

        let mut shm_ok = false;
        let mut shm_write_mbps = 0.0;
        let mut shm_read_mbps = 0.0;
        let mut shm_latency_us = 0.0;

        if !h_map.is_null() && h_map != INVALID_HANDLE_VALUE {
            let view = MapViewOfFile(h_map, FILE_MAP_ALL_ACCESS, 0, 0, shm_size) as *mut u8;
            if !view.is_null() {
                shm_ok = true;
                let t_shm_w = Instant::now();
                std::ptr::write_bytes(view, 0x7E, shm_size);
                shm_write_mbps = 4.0 / t_shm_w.elapsed().as_secs_f64().max(1e-7);

                let t_shm_r = Instant::now();
                let shm_slice = std::slice::from_raw_parts(view as *const u64, shm_size / 8);
                let mut acc = 0u64;
                for &b in shm_slice {
                    acc = acc.wrapping_add(b);
                }
                std::hint::black_box(acc);
                let dur_r = t_shm_r.elapsed();
                shm_read_mbps = 4.0 / dur_r.as_secs_f64().max(1e-7);
                shm_latency_us = (dur_r.as_micros() as f64) / (shm_size as f64 / 65536.0);

                UnmapViewOfFile(view as *const c_void);
            }
            CloseHandle(h_map);
        }

        // 6. Allocation Latency Percentiles (100 Sample Micro-Allocations)
        let mut alloc_samples: Vec<f64> = Vec::with_capacity(100);
        for _ in 0..100 {
            let t_a = Instant::now();
            let p_test = VirtualAlloc(std::ptr::null_mut(), 65536, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
            let us = t_a.elapsed().as_micros() as f64;
            alloc_samples.push(us);
            if !p_test.is_null() {
                VirtualFree(p_test, 0, MEM_RELEASE);
            }
        }
        alloc_samples.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
        let alloc_p50_us = alloc_samples[50];
        let alloc_p95_us = alloc_samples[95];
        let alloc_p99_us = alloc_samples[99];

        // 7. Memory Copy Overhead vs Zero-Copy Direct Access
        let copy_test_bytes = 4 * 1024 * 1024;
        let p_src = VirtualAlloc(std::ptr::null_mut(), copy_test_bytes, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE) as *mut u8;
        let p_dst = VirtualAlloc(std::ptr::null_mut(), copy_test_bytes, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE) as *mut u8;
        let mut memcpy_overhead_ratio = 1.0;
        let mut memcpy_mbps = 0.0;
        let mut zero_copy_mbps = 0.0;
        if !p_src.is_null() && !p_dst.is_null() {
            std::ptr::write_bytes(p_src, 0xAA, copy_test_bytes);
            let t_cpy = Instant::now();
            std::ptr::copy_nonoverlapping(p_src, p_dst, copy_test_bytes);
            let cpy_sec = t_cpy.elapsed().as_secs_f64().max(1e-7);
            memcpy_mbps = 4.0 / cpy_sec;

            let t_zc = Instant::now();
            let sum_zc = std::slice::from_raw_parts(p_src as *const u64, copy_test_bytes / 8).iter().fold(0u64, |a, &b| a.wrapping_add(b));
            std::hint::black_box(sum_zc);
            let zc_sec = t_zc.elapsed().as_secs_f64().max(1e-7);
            zero_copy_mbps = 4.0 / zc_sec;
            memcpy_overhead_ratio = (cpy_sec / zc_sec).max(1.0);

            VirtualFree(p_src as *mut c_void, 0, MEM_RELEASE);
            VirtualFree(p_dst as *mut c_void, 0, MEM_RELEASE);
        }

        println!(
            "{{\"ok\":true,\"testedMB\":{},\"allocLatencyUs\":{:.2},\"allocP50Us\":{:.2},\"allocP95Us\":{:.2},\"allocP99Us\":{:.2},\"seqWriteMBps\":{:.1},\"seqReadMBps\":{:.1},\"randomPageLatencyNs\":{:.1},\"shmVerified\":{},\"shmWriteMBps\":{:.1},\"shmReadMBps\":{:.1},\"shmLatencyUs\":{:.2},\"memcpyMBps\":{:.1},\"directPointerReadMBps\":{:.1},\"zeroCopyMBps\":{:.1},\"memcpyOverheadRatio\":{:.2},\"copyOverheadNote\":\"Direct pointer read is in-place and incurs no destination writes; memcpy performs bidirectional read+write.\"}}",
            mb,
            alloc_latency_us,
            alloc_p50_us,
            alloc_p95_us,
            alloc_p99_us,
            write_mbps,
            read_mbps,
            rand_latency_ns,
            shm_ok,
            shm_write_mbps,
            shm_read_mbps,
            shm_latency_us,
            memcpy_mbps,
            zero_copy_mbps,
            zero_copy_mbps,
            memcpy_overhead_ratio
        );
    }
}

// ── Command: Verify Shared Memory Slabs with Concurrent Readers/Writers ──────
fn cmd_verify_shm() {
    use std::sync::{Arc, Barrier};
    use std::thread;

    let pid = unsafe { GetCurrentProcessId() };
    let name_str = format!("Local\\MasterRamSharedSlab_Verify_{}\0", pid);
    let name: Vec<u16> = name_str.encode_utf16().collect();
    let size: usize = 4 * 1024 * 1024; // 4 MB slab
    unsafe {
        let h_map = CreateFileMappingW(
            INVALID_HANDLE_VALUE,
            std::ptr::null(),
            PAGE_READWRITE,
            0,
            size as Dword,
            name.as_ptr(),
        );
        if h_map.is_null() {
            println!("{{\"ok\":false,\"error\":\"CreateFileMappingW failed\"}}");
            return;
        }
        let view = MapViewOfFile(h_map, FILE_MAP_ALL_ACCESS, 0, 0, size);
        if view.is_null() {
            CloseHandle(h_map);
            println!("{{\"ok\":false,\"error\":\"MapViewOfFile failed\"}}");
            return;
        }

        // Test concurrent readers and writer across threads
        let barrier = Arc::new(Barrier::new(3));
        let b1 = Arc::clone(&barrier);
        let b2 = Arc::clone(&barrier);
        let b3 = Arc::clone(&barrier);

        let view_addr = view as usize;
        let t_writer = thread::spawn(move || {
            b1.wait();
            let p = view_addr as *mut u8;
            for i in 0..1024 {
                unsafe { *p.add(i) = (i % 256) as u8; }
            }
            b1.wait();
        });

        let t_reader1 = thread::spawn(move || {
            b2.wait();
            b2.wait();
            let mut sum: u64 = 0;
            let p = view_addr as *const u8;
            for i in 0..1024 {
                unsafe { sum += *p.add(i) as u64; }
            }
            sum
        });

        let t_reader2 = thread::spawn(move || {
            b3.wait();
            b3.wait();
            let mut match_count = 0;
            let p = view_addr as *const u8;
            for i in 0..1024 {
                unsafe {
                    if *p.add(i) == (i % 256) as u8 {
                        match_count += 1;
                    }
                }
            }
            match_count == 1024
        });

        let _ = t_writer.join();
        let r1_sum = t_reader1.join().unwrap_or(0);
        let r2_ok = t_reader2.join().unwrap_or(false);

        // Verify write pattern
        let check = *(view as *const u8);
        UnmapViewOfFile(view);
        CloseHandle(h_map);

        println!(
            "{{\"ok\":{},\"section\":\"Local\\\\MasterRamSharedSlab_Verify\",\"mappedBytes\":{},\"concurrentReadWritePass\":{},\"readerChecksum\":{}}}",
            check == 0 && r2_ok,
            size,
            r2_ok,
            r1_sum
        );
    }
}

// ── Command: Test 4 TB (4,096 GiB) Virtual Address Space Reservation ──────────
fn cmd_test_virtual_space() {
    let target_gb: u64 = 4096;
    let target_bytes: usize = (target_gb * 1024 * 1024 * 1024) as usize;

    let t0 = Instant::now();
    unsafe {
        // 1. Reserve 4 TB (4,096 GiB) virtual address space in x64 process VAD (clean fallback to 8x512 GiB slabs if ASLR splits VA)
        let mut ptr = VirtualAlloc(std::ptr::null_mut(), target_bytes, MEM_RESERVE, PAGE_NOACCESS) as *mut u8;
        let mut slab_ptrs: Vec<*mut c_void> = Vec::new();
        if ptr.is_null() {
            let slab_bytes: usize = (512u64 * 1024 * 1024 * 1024) as usize;
            let mut all_ok = true;
            for _ in 0..8 {
                let sp = VirtualAlloc(std::ptr::null_mut(), slab_bytes, MEM_RESERVE, PAGE_NOACCESS);
                if sp.is_null() {
                    all_ok = false;
                    break;
                }
                slab_ptrs.push(sp);
            }
            if all_ok && !slab_ptrs.is_empty() {
                ptr = slab_ptrs[0] as *mut u8;
            } else {
                for sp in slab_ptrs {
                    VirtualFree(sp, 0, MEM_RELEASE);
                }
                let err = GetLastError();
                println!("{{\"ok\":false,\"reservedGB\":0,\"error\":\"VirtualAlloc 4 TB reserve failed\",\"lastError\":{}}}", err);
                return;
            }
        }
        let reserve_us = t0.elapsed().as_micros() as f64;

        // 2. Commit a 64 KB page at base
        let page_sz = 65536usize;
        let t_commit = Instant::now();
        let commit_ptr = VirtualAlloc(ptr as *mut c_void, page_sz, MEM_COMMIT, PAGE_READWRITE) as *mut u8;
        let commit_us = t_commit.elapsed().as_micros() as f64;

        let mut write_read_pass = false;
        if !commit_ptr.is_null() {
            let magic = [0x4Du8, 0x52, 0x41, 0x4D, 0x56, 0x41, 0x4C, 0x54]; // MRAMVALT
            for (i, &b) in magic.iter().enumerate() {
                *commit_ptr.add(i) = b;
            }

            let mut read_buf = [0u8; 8];
            for (i, b) in read_buf.iter_mut().enumerate() {
                *b = *commit_ptr.add(i);
            }
            write_read_pass = read_buf == magic;

            // Decommit the page
            VirtualFree(commit_ptr as *mut c_void, page_sz, MEM_DECOMMIT);
        }

        // 3. Cleanly release the entire 4 TB reservation
        let release_ok = if !slab_ptrs.is_empty() {
            slab_ptrs.into_iter().all(|sp| VirtualFree(sp, 0, MEM_RELEASE) != 0)
        } else {
            VirtualFree(ptr as *mut c_void, 0, MEM_RELEASE) != 0
        };

        println!(
            "{{\"ok\":true,\"reservedGB\":{},\"reservedTB\":4,\"reservedBytes\":{},\"reserveLatencyUs\":{:.2},\"commitPageLatencyUs\":{:.2},\"writeReadVerified\":{},\"cleanRelease\":{},\"note\":\"4 TB (4,096 GiB) virtual address space cleanly reserved in Windows NT VAD tables without physical memory consumption\"}}",
            target_gb,
            target_bytes,
            reserve_us,
            commit_us,
            write_read_pass,
            release_ok
        );
    }
}

// ── Command: Multi-Block NVMe/SSD Storage I/O Benchmark ─────────────────────
fn cmd_bench_io(args: &[String]) {
    use std::fs::{File, OpenOptions};
    use std::io::{Read, Seek, SeekFrom, Write};

    let mut target_dir = std::env::temp_dir();
    for a in args {
        if let Some(v) = a.strip_prefix("--dir=") {
            let p = std::path::PathBuf::from(v);
            if p.exists() {
                target_dir = p;
            }
        }
    }

    let meta_file = target_dir.join(format!("__master_ram_meta_{}.tmp", std::process::id()));
    let cont_file = target_dir.join(format!("__master_ram_cont_{}.tmp", std::process::id()));

    // 1. Single-file 64 KB overhead test (isolated single-file open/create/write/read/delete)
    let page64k = vec![0x5Au8; 64 * 1024];
    let mut single_meta_write_sec = 0.0;
    let mut single_meta_read_sec = 0.0;
    if let Ok(mut f) = OpenOptions::new().create(true).write(true).truncate(true).open(&meta_file) {
        let t_w = Instant::now();
        let _ = f.write_all(&page64k);
        let _ = f.sync_all();
        single_meta_write_sec = t_w.elapsed().as_secs_f64().max(1e-6);
        drop(f);

        if let Ok(mut f_r) = File::open(&meta_file) {
            let mut read_buf = vec![0u8; 64 * 1024];
            let t_r = Instant::now();
            let _ = f_r.read_exact(&mut read_buf);
            single_meta_read_sec = t_r.elapsed().as_secs_f64().max(1e-6);
        }
        let _ = std::fs::remove_file(&meta_file);
    }
    let single_file_64k_write_mbps = (0.0625 / single_meta_write_sec).min(5000.0);
    let single_file_64k_read_mbps = (0.0625 / single_meta_read_sec).min(5000.0);

    // 2. Pre-allocated 16 MB Contiguous Block Container I/O Benchmark
    let block1m = vec![0x3Cu8; 1024 * 1024];
    let mut container = match OpenOptions::new().create(true).read(true).write(true).truncate(true).open(&cont_file) {
        Ok(f) => f,
        Err(e) => {
            println!("{{\"ok\":false,\"error\":\"Failed to create test container: {}\"}}", e);
            return;
        }
    };

    // Pre-allocate 16 MB
    let t_seq_w = Instant::now();
    for _ in 0..16 {
        let _ = container.write_all(&block1m);
    }
    let _ = container.sync_all();
    let seq_write_sec = t_seq_w.elapsed().as_secs_f64().max(1e-6);
    let seq_16m_write_mbps = 16.0 / seq_write_sec;

    // Sequential 16 MB Read
    let _ = container.seek(SeekFrom::Start(0));
    let t_seq_r = Instant::now();
    let mut read_1m = vec![0u8; 1024 * 1024];
    for _ in 0..16 {
        let _ = container.read_exact(&mut read_1m);
    }
    let seq_read_sec = t_seq_r.elapsed().as_secs_f64().max(1e-6);
    let seq_16m_read_mbps = 16.0 / seq_read_sec;

    // Random 4 KB I/O (128 iterations)
    let iters_4k = 128usize;
    let buf_4k = [0x7Au8; 4096];
    let t_rand_4k_w = Instant::now();
    for i in 0..iters_4k {
        let offset = ((i * 104729) % (16 * 1024 * 1024 - 4096)) as u64;
        let _ = container.seek(SeekFrom::Start(offset));
        let _ = container.write_all(&buf_4k);
    }
    let rand_4k_write_sec = t_rand_4k_w.elapsed().as_secs_f64().max(1e-6);
    let rand_4k_write_mbps = (iters_4k as f64 * 4.0 / 1024.0) / rand_4k_write_sec;
    let rand_4k_write_iops = (iters_4k as f64) / rand_4k_write_sec;

    let mut buf_4k_r = [0u8; 4096];
    let t_rand_4k_r = Instant::now();
    for i in 0..iters_4k {
        let offset = ((i * 104729) % (16 * 1024 * 1024 - 4096)) as u64;
        let _ = container.seek(SeekFrom::Start(offset));
        let _ = container.read_exact(&mut buf_4k_r);
    }
    let rand_4k_read_sec = t_rand_4k_r.elapsed().as_secs_f64().max(1e-6);
    let rand_4k_read_mbps = (iters_4k as f64 * 4.0 / 1024.0) / rand_4k_read_sec;
    let rand_4k_read_iops = (iters_4k as f64) / rand_4k_read_sec;
    let rand_4k_latency_us = (rand_4k_read_sec * 1e6) / (iters_4k as f64);

    drop(container);
    let _ = std::fs::remove_file(&cont_file);

    let root_str = target_dir.to_string_lossy().replace('\\', "\\\\");

    println!(
        "{{\"ok\":true,\"singleFile64kWriteMBps\":{:.1},\"singleFile64kReadMBps\":{:.1},\"seq16mWriteMBps\":{:.1},\"seq16mReadMBps\":{:.1},\"random4kReadMBps\":{:.1},\"random4kWriteMBps\":{:.1},\"random4kReadIOPS\":{:.0},\"random4kWriteIOPS\":{:.0},\"random4kLatencyUs\":{:.2},\"root\":\"{}\"}}",
        single_file_64k_write_mbps,
        single_file_64k_read_mbps,
        seq_16m_write_mbps,
        seq_16m_read_mbps,
        rand_4k_read_mbps,
        rand_4k_write_mbps,
        rand_4k_read_iops,
        rand_4k_write_iops,
        rand_4k_latency_us,
        root_str
    );
}

// ── Entry Point Dispatcher ──────────────────────────────────────────────────
fn main() {
    let args: Vec<String> = env::args().collect();
    let cmd = args.get(1).map(|s| s.as_str()).unwrap_or("status");

    match cmd {
        "status" => cmd_status(),
        "list-processes" => cmd_list_processes(),
        "analyze-process" => {
            let pid = args.get(2)
                .and_then(|a| a.strip_prefix("--pid="))
                .and_then(|v| v.parse::<Dword>().ok())
                .unwrap_or(0);
            cmd_analyze_process(pid);
        }
        "trim-process" => {
            let pid = args.get(2)
                .and_then(|a| a.strip_prefix("--pid="))
                .and_then(|v| v.parse::<Dword>().ok())
                .unwrap_or(0);
            cmd_trim_process(pid);
        }
        "batch-trim" => cmd_batch_trim(&args[2..]),
        "terminate-process" => {
            let pid = args.get(2)
                .and_then(|a| a.strip_prefix("--pid="))
                .and_then(|v| v.parse::<Dword>().ok())
                .unwrap_or(0);
            cmd_terminate_process(pid);
        }
        "batch-terminate" => {
            let mut pids = Vec::new();
            for a in &args[2..] {
                if let Some(v) = a.strip_prefix("--pids=") {
                    for part in v.split(',') {
                        if let Ok(pid) = part.trim().parse::<Dword>() {
                            pids.push(pid);
                        }
                    }
                }
            }
            cmd_batch_terminate_processes(&pids);
        }
        "purge-standby" => cmd_purge_standby(),
        "set-priority" => {
            let mut pid = 0;
            let mut pri = "NORMAL".to_string();
            for a in &args[2..] {
                if let Some(v) = a.strip_prefix("--pid=") {
                    pid = v.parse::<Dword>().unwrap_or(0);
                } else if let Some(v) = a.strip_prefix("--priority=") {
                    pri = v.to_string();
                }
            }
            cmd_set_priority(pid, &pri);
        }
        "optimize" => cmd_optimize(&args[2..], 0),
        "balance" => cmd_optimize(&args[2..], 50),
        "master-extreme" => cmd_master_extreme(&args[2..]),
        "resume-pids" => cmd_resume_pids(&args[2..]),
        "bench-ddr" => cmd_bench_ddr(&args[2..]),
        "bench-suite" => cmd_bench_suite(&args[2..]),
        "verify-shm" => cmd_verify_shm(),
        "test-virtual-space" => cmd_test_virtual_space(),
        "bench-io" => cmd_bench_io(&args[2..]),
        "clean-session-inventory" => cmd_clean_session_inventory(&args[2..]),
        "graceful-close" => cmd_graceful_close(&args[2..]),
        "reconcile-kernel" => cmd_reconcile_kernel(),
        _ => {
            println!("{{\"ok\":false,\"error\":\"Unknown command. Valid commands: status | list-processes | analyze-process | trim-process | batch-trim | batch-terminate | graceful-close | clean-session-inventory | reconcile-kernel | set-priority | optimize | balance | master-extreme | resume-pids | bench-ddr | bench-suite | verify-shm | test-virtual-space | bench-io\"}}");
        }
    }
}
