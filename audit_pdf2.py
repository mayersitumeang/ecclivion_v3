import re, glob

def blok_seimbang(s, i, buka='(', tutup=')'):
    d=0
    for k in range(i, len(s)):
        if s[k]==buka: d+=1
        elif s[k]==tutup:
            d-=1
            if d==0: return s[i:k+1]
    return ''

masalah=[]
total=0
for f in sorted(glob.glob('public/js/modules/*.js')):
    src=open(f).read()
    for m in re.finditer(r'autoTable\s*\(', src):
        blok = blok_seimbang(src, src.index('(', m.start()))
        if not blok: continue
        hm = re.search(r'head:\s*\[\[', blok)
        if not hm: continue
        heads_raw = blok_seimbang(blok, blok.index('[', hm.start()+5), '[', ']')
        heads = [a or b or c for a,b,c in re.findall(r"'([^']*)'|\"([^\"]*)\"|`([^`]*)`", heads_raw)]
        # kolom numerik: judul debit/kredit TANPA kata "akun"
        idxs=[i for i,h in enumerate(heads)
              if re.search(r'\b(debit|debet|kredit|credit|nominal|jumlah|saldo|total|anggaran|realisasi|nilai|harga|biaya|beban|penyusutan|akumulasi|sisa|selisih|rp)\b', h, re.I) and not re.search(r'akun|account|kode|nama|tanggal|periode|status|keterangan|catatan', h, re.I)]
        if not idxs: continue
        total+=1
        csm = re.search(r'columnStyles\s*:\s*\{', blok)
        csx = blok_seimbang(blok, blok.index('{', csm.start()+12), '{', '}') if csm else ''
        global_right = bool(re.search(r"styles\s*:\s*\{[^{}]*halign\s*:\s*'right'", blok))
        kurang=[]
        for i in idxs:
            em = re.search(rf'(?<!\d)\b{i}\s*:\s*\{{', csx)
            gaya = blok_seimbang(csx, csx.index('{', em.start()+len(str(i))), '{','}') if em else ''
            if not (global_right or "halign:'right'" in gaya.replace(' ','') or 'halign:"right"' in gaya.replace(' ','')):
                kurang.append(f"kolom {i} = {heads[i]}")
        if kurang:
            judul = re.findall(r"pdfHeader\(doc,\s*'([^']*)'", src[max(0,m.start()-2500):m.start()])
            masalah.append((f.split('/')[-1], judul[-1] if judul else '?', kurang))

print(f"Tabel PDF dengan kolom nominal Debit/Kredit: {total}")
if masalah:
    print("\n=== BELUM RATA KANAN ===")
    for f,j,k in masalah: print(f"  ✗ {f:30} {j[:36]:38} {'; '.join(k)}")
else:
    print("\n✓ Semua kolom nominal Debit/Kredit sudah rata kanan.")
