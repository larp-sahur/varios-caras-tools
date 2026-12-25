"""Prepara o motor de cálculo do Path of Building 2 (MIT) para a aba Building: copia só o que o cálculo usa e troca a sintaxe própria do LuaJIT deles
(+=, ?., continue, const, |x| -> y) por Lua comum. uso, dentro de app/: python3 tools/build-engine.py <PathOfBuilding-PoE2> [luajit para conferir]"""
import sys, os, re, shutil, subprocess
SRC, OUT = sys.argv[1], 'src/engine/pob'; LJ = sys.argv[2] if len(sys.argv) > 2 else shutil.which('luajit')
TOK = re.compile(r'(--\[(=*)\[.*?\]\2\])|(--[^\n]*)|(\[(=*)\[.*?\]\5\])|("(?:\\.|[^"\\\n])*"|\'(?:\\.|[^\'\\\n])*\')|([A-Za-z_]\w*)|(0[xX][\da-fA-F]+|\d*\.?\d+(?:[eE][+-]?\d+)?)|(\?\.|\?\?=?|\.\.=|\.\.\.|\.\.|::|[+\-*/%^]=|==|~=|!=|<=|>=|.)|(\s+)', re.S)
def lex(s):
    out, i = [], 0
    while i < len(s):
        m = re.compile(r'\s+').match(s, i)
        if m: out.append(['w', m[0]]); i = m.end(); continue
        m = TOK.match(s, i); k = 'c' if m[1] or m[3] else 's' if m[4] or m[6] else 'n' if m[7] else 'd' if m[8] else 'o'; out.append([k, m[0]]); i = m.end()
    return out
def conv(s, f):
    if not re.search(r'\?\.|\?\?|\bcontinue\b|\bconst\s+\w|\|\s*->|(?<![=<>~])(?:\+|-|\*|/|%|\^|\.\.)=(?!=)|!=', s): return s
    t = lex(s); T = [x for x in t]; sig = lambda i, d: next((j for j in (range(i + d, len(T)) if d > 0 else range(i + d, -1, -1)) if T[j][0] not in 'wc' and T[j][1]), None)
    CL = {')': '(', ']': '[', '}': '{'}
    def start(i):  # começo da expressão que termina no token i
        while True:
            if T[i][1] in CL:
                d = 0; j = i
                while True:
                    if T[j][0] == 'o' and T[j][1] == T[i][1]: d += 1
                    if T[j][0] == 'o' and T[j][1] == CL[T[i][1]]: d -= 1
                    if d == 0: break
                    j -= 1
                i = j; p = sig(i, -1)
                if p is not None and (T[p][0] == 'n' and T[p][1] not in KW or T[p][1] in CL or T[p][0] == 's'): i = p; continue
                return i
            p = sig(i, -1)
            if p is not None and T[p][1] in ('.', ':'): i = sig(p, -1); continue
            return i
    # ?.
    i = 0
    while i < len(T):
        if T[i][0] == 'o' and T[i][1] == '?.':
            a = sig(i, -1); b = start(a); n = sig(i, 1); T[b][1] = '_opt(' + T[b][1]; T[i][1] = ','
            if T[n][1] == '[':
                d = 0; j = n
                while True:
                    d += (T[j][1] == '[') - (T[j][1] == ']') if T[j][0] == 'o' else 0
                    if d == 0: break
                    j += 1
                T[n][1] = ''; T[j][1] = ')'
            else: T[n][1] = f'"{T[n][1]}")'; T[n][0] = 'n'
        elif T[i][0] == 'o' and T[i][1] == '!=': T[i][1] = '~='
        elif T[i][0] == 'o' and T[i][1].startswith('??'): raise SystemExit(f'{f}: ?? sem conversão')
        i += 1
    for i in range(len(T)):
        if T[i] == ['n', 'const'] and T[sig(i, 1)][0] == 'n': T[i][1] = 'local'
    # |a, b| -> expr
    i = 0
    while i < len(T):
        if T[i] == ['o', '|']:
            j = i + 1
            while T[j][1] != '|': j += 1
            a = sig(j, 1); b = sig(a, 1); assert T[a][1] == '-' and T[b][1] == '>', f; T[i][1] = 'function('; T[j][1] = ') return'; T[a][1] = T[b][1] = ''; d = 0; e = sig(b, 1); last = e; need = True
            while e is not None:
                k, v = T[e]
                if d == 0 and not need and (v in END or (k == 'n' and v not in BIN) or (k == 'o' and v in ',;')): break
                if k == 'o' and v in '([{': d += 1
                if k == 'o' and v in ')]}':
                    if d == 0: break
                    d -= 1
                need = (k == 'o' and v not in ')]}') or (k == 'n' and v in BIN); last = e; e = sig(e, 1)
            T[last][1] += ' end'; T[j][0] = 'n'; i = j
        i += 1
    # op= : lado direito vai até o fim do comando
    for i in range(len(T)):
        if T[i][0] == 'o' and re.fullmatch(r'(\+|-|\*|/|%|\^|\.\.)=', T[i][1]):
            a = sig(i, -1); b = start(a); lhs = ''.join(x[1] for x in T[b:a + 1]); d = 0; j = sig(i, 1); last = j; need = True
            while j is not None:
                k, v = T[j]
                if d == 0 and not need and (v in END or (k in 'n' and v not in BIN) or (k == 'o' and v in ';,') or k == 'd'): break
                if d == 0 and v in END - {'function'} and k == 'n': break
                if k == 'n' and v == 'function' or v == 'then' and d > 0: pass
                if v in '([{' and k == 'o': d += 1
                if v in ')]}' and k == 'o':
                    if d == 0: break
                    d -= 1
                need = (k == 'o' and v not in ')]}') or (k == 'n' and v in BIN); last = j; j = sig(j, 1)
            T[i][1] = '= ' + lhs + ' ' + T[i][1][:-1] + ' ('; T[last][1] += ')' + (' ' if last + 1 < len(T) and T[last + 1][0] == 'n' else '')
    # continue -> goto, com o rótulo no fim do corpo do laço
    st, n = [], 0; IF = []
    for i in range(len(T)):
        k, v = T[i]
        if k != 'n': continue
        p = sig(i, -1)
        if p is not None and T[p][1] in ('.', ':', '::', 'goto'): continue
        if v in ('for', 'while'): st.append(['wait', None])
        elif v == 'do':
            if st and st[-1][0] == 'wait': st[-1] = ['loop', None]
            else: st.append(['blk', None])
        elif v == 'repeat': st.append(['loop', None])
        elif v in ('if', 'function'): st.append([v, None])
        elif v == 'continue':
            L = next((x for x in reversed(st) if x[0] == 'loop'), None)
            if not L: print('continue fora de laço:', f, ''.join(x[1] for x in T[max(0, i - 40):i + 12])[-300:], st[-4:]); continue
            if not L[1]: n += 1; L[1] = f'_cont{n}'
            T[i][1] = f'goto {L[1]}'
        elif v in ('end', 'until'):
            x = st.pop()
            if x[1]: T[i][1] = f'::{x[1]}:: ' + v
    return ''.join(x[1] for x in T)
KW = set('and break do else elseif end false for function goto if in local nil not or repeat return then true until while continue'.split()); BIN = {'and', 'or', 'not'}; END = KW - BIN - {'nil', 'true', 'false', 'function'}
# correções próprias sobre o código deles: (arquivo, trecho, troca)
FIX = [('src/Classes/ConfigTab.lua', 'if v ~= self:GetDefaultState(k, type(v)) then', 'if v ~= self:GetDefaultState(k, type(v)) or (v == 0 and zeroCounts[k]) then'),  # o 0 digitado sumia ao salvar
       ('src/Classes/ConfigTab.lua', 'local configModBrowser = require("Modules.ConfigModBrowser")', 'local configModBrowser = require("Modules.ConfigModBrowser")\nlocal zeroCounts = { }\nfor _, varData in ipairs(varList) do if varData.type == "countAllowZero" then zeroCounts[varData.var] = true end end')]
if __name__ == '__main__':
    shutil.rmtree(OUT, ignore_errors=True); n = 0
    def put(rel, to=None):
        global n
        b = open(os.path.join(SRC, rel), 'rb').read(); d = os.path.join(OUT, to or rel.replace('src/', '', 1)); os.makedirs(os.path.dirname(d), exist_ok=True)
        if rel.endswith('.lua') and '/Data/' not in rel and '/TreeData/' not in rel: b = conv(b.decode('utf8').replace('\r\n', '\n').lstrip('\ufeff'), rel)
        if isinstance(b, str):
            for f, x, y in FIX:
                if f == rel: assert b.count(x) == 1, (f, x); b = b.replace(x, y)
            b = b.encode('utf8')
        open(d, 'wb').write(b); n += 1
    for f in ('GameVersions.lua', 'Launch.lua', '_SimpleGraphic.def.lua'): put('src/' + f)
    for base, _, fs in os.walk(os.path.join(SRC, 'src')):
        r = os.path.relpath(base, SRC).replace(os.sep, '/')
        if not r.startswith(('src/Classes', 'src/Modules', 'src/Data')): continue
        for f in fs:
            if f.endswith('.lua'): put(f'{r}/{f}')
    for f in ('tree.lua',): put('src/TreeData/1_0/' + f)
    put('src/TreeData/legion/tree-legion.lua')
    for f in ('base64.lua', 'dkjson.lua', 'sha2.lua', 'xml.lua'): put('runtime/lua/' + f, 'lib/' + f)
    for f in os.listdir(os.path.join(SRC, 'runtime/lua/sha1')):
        if 'lua53' not in f: put('runtime/lua/sha1/' + f, 'lib/sha1/' + f)
    shutil.copy(os.path.join(SRC, 'LICENSE.md'), os.path.join(OUT, 'LICENSE.md'))
    v = subprocess.run(['git', '-C', SRC, 'log', '-1', '--format=%H %cs'], capture_output=True, text=True).stdout.strip(); open(os.path.join(OUT, 'VERSION'), 'w').write(v + '\n')
    bad = 0
    if LJ:
        for base, _, fs in os.walk(OUT):
            for f in fs:
                if f.endswith('.lua'):
                    r = subprocess.run([LJ, '-e', f'local f,e=loadfile({os.path.join(base, f)!r}) if not f then io.stderr:write(e) os.exit(1) end'], capture_output=True, text=True)
                    if r.returncode: bad += 1; print(r.stderr[:300])
    print(n, 'arquivos', 'com erro:', bad, sum(os.path.getsize(os.path.join(b, f)) for b, _, fs in os.walk(OUT) for f in fs) // 1024 // 1024, 'MB')
