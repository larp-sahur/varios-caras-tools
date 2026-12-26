// Módulo nativo mínimo (N-API) para o Windows: janela em foco, teclas e mouse.
// Não abre o processo do jogo nem lê a memória dele. As funções napi_* são obtidas do próprio executável.
// Compilar: x86_64-w64-mingw32-gcc -O2 -s -shared -static-libgcc native/janela.c -o src/main/janela.node -luser32
#include <windows.h>
typedef void *env_t, *val_t, *info_t; typedef val_t (*cb_t)(env_t, info_t);
#define FN(name, ...) typedef int (*name##_t)(__VA_ARGS__); static name##_t p_##name;
FN(napi_create_function, env_t, const char *, size_t, cb_t, void *, val_t *)
FN(napi_set_named_property, env_t, val_t, const char *, val_t)
FN(napi_get_cb_info, env_t, info_t, size_t *, val_t *, val_t *, void **)
FN(napi_get_value_int32, env_t, val_t, int *)
FN(napi_get_value_string_utf16, env_t, val_t, WCHAR *, size_t, size_t *)
FN(napi_create_string_utf16, env_t, const WCHAR *, size_t, val_t *)
FN(napi_create_int32, env_t, int, val_t *)
FN(napi_get_boolean, env_t, unsigned char, val_t *)
static val_t jbool(env_t e, int b) { val_t v = 0; p_napi_get_boolean(e, b != 0, &v); return v; }
static HWND by_title(env_t e, info_t i) { WCHAR t[260] = {0}; size_t n = 1, len = 0; val_t a[1] = {0}; p_napi_get_cb_info(e, i, &n, a, 0, 0); if (n < 1 || p_napi_get_value_string_utf16(e, a[0], t, 260, &len)) return 0; return FindWindowW(0, t); }
static val_t foreground(env_t e, info_t i) { WCHAR t[260]; HWND h = GetForegroundWindow(); int n = h ? GetWindowTextW(h, t, 260) : 0; val_t v = 0; p_napi_create_string_utf16(e, t, n, &v); return v; }
static val_t focus(env_t e, info_t i) { HWND h = by_title(e, i); if (h && IsIconic(h)) ShowWindow(h, SW_RESTORE); return jbool(e, h && SetForegroundWindow(h)); }
/** Número do programa dono de uma janela, para captar só o som dele. Só pergunta ao Windows: não abre o programa. */
static val_t pid(env_t e, info_t i) { size_t n = 1; val_t a[1] = {0}, v = 0; int w = 0; DWORD p = 0; p_napi_get_cb_info(e, i, &n, a, 0, 0); if (n && !p_napi_get_value_int32(e, a[0], &w)) GetWindowThreadProcessId((HWND)(LONG_PTR)w, &p); p_napi_create_int32(e, (int)p, &v); return v; }
static val_t held(env_t e, info_t i) { size_t n = 1; val_t a[1] = {0}; int vk = 0; p_napi_get_cb_info(e, i, &n, a, 0, 0); if (n) p_napi_get_value_int32(e, a[0], &vk); return jbool(e, GetAsyncKeyState(vk) & 0x8000); }
static val_t key(env_t e, info_t i) {
  size_t n = 2; val_t a[2] = {0}; int vk = 0, up = 0; p_napi_get_cb_info(e, i, &n, a, 0, 0); if (n < 2 || p_napi_get_value_int32(e, a[0], &vk) || p_napi_get_value_int32(e, a[1], &up)) return jbool(e, 0);
  INPUT in = {0}; in.type = INPUT_KEYBOARD; in.ki.wVk = (WORD)vk; in.ki.wScan = (WORD)MapVirtualKeyW(vk, 0); in.ki.dwFlags = up ? KEYEVENTF_KEYUP : 0; return jbool(e, SendInput(1, &in, sizeof in) == 1);
}
/** Ctrl + tecla num bloco só: solta Alt e Shift, garante o Ctrl e aperta a tecla sem intervalo. Devolve se o Ctrl já estava apertado. */
static val_t chord(env_t e, info_t i) {
  size_t n = 1; val_t a[1] = {0}; int vk = 0; p_napi_get_cb_info(e, i, &n, a, 0, 0); if (!n || p_napi_get_value_int32(e, a[0], &vk)) return jbool(e, 0);
  INPUT in[4] = {0}; int k = 0; const int had = (GetAsyncKeyState(VK_CONTROL) & 0x8000) != 0; const WORD mods[2] = {VK_MENU, VK_SHIFT};
  for (int m = 0; m < 2; m++) if (GetAsyncKeyState(mods[m]) & 0x8000) { in[k].type = INPUT_KEYBOARD; in[k].ki.wVk = mods[m]; in[k].ki.wScan = (WORD)MapVirtualKeyW(mods[m], 0); in[k++].ki.dwFlags = KEYEVENTF_KEYUP; }
  const WORD ks[2] = {VK_CONTROL, (WORD)vk}; for (int m = 0; m < 2; m++) { in[k].type = INPUT_KEYBOARD; in[k].ki.wVk = ks[m]; in[k++].ki.wScan = (WORD)MapVirtualKeyW(ks[m], 0); }
  SendInput(k, in, sizeof(INPUT)); return jbool(e, had);
}
__declspec(dllexport) val_t napi_register_module_v1(env_t e, val_t exports) {
  HMODULE m = GetModuleHandleW(0);
#define GET(name) if (!(p_##name = (name##_t)(void *)GetProcAddress(m, #name))) return exports;
  GET(napi_create_function) GET(napi_set_named_property) GET(napi_get_cb_info) GET(napi_get_value_int32) GET(napi_get_value_string_utf16) GET(napi_create_string_utf16) GET(napi_get_boolean) GET(napi_create_int32)
  struct { const char *n; cb_t f; } fs[] = {{"foreground", foreground}, {"focus", focus}, {"held", held}, {"key", key}, {"chord", chord}, {"pid", pid}};
  for (int k = 0; k < 6; k++) { val_t f; if (!p_napi_create_function(e, fs[k].n, (size_t)-1, fs[k].f, 0, &f)) p_napi_set_named_property(e, exports, fs[k].n, f); }
  return exports;
}
