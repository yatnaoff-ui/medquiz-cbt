import os
import re
import json
import pymupdf

PDF_CONFIG = [
    ("1_UAM_3.3_Calcaneus.pdf", "UAM 3.3 Calcaneus", "uam-3-3-calcaneus"),
    ("2_UAS_3.3_Calcaneus.pdf", "UAS 3.3 Calcaneus", "uas-3-3-calcaneus"),
    ("3_UAM_3.3_Aldosteron.pdf", "UAM 3.3 Aldosteron", "uam-3-3-aldosteron"),
    ("4_UAS_3.3_Aldosteron.pdf", "UAS 3.3 Aldosteron", "uas-3-3-aldosteron"),
    ("5_UAM_3.3_Cerebrum.pdf", "UAM 3.3 Cerebrum", "uam-3-3-cerebrum"),
    ("6_UAS_3.3_Cerebrum.pdf", "UAS 3.3 Cerebrum", "uas-3-3-cerebrum"),
]

UPLOAD_DIR = "/home/antigravity/upload"
OUT_JSON = "/home/antigravity/medquiz/data/questions.json"
IMG_DIR = "/home/antigravity/medquiz/public/uploads/questions"
os.makedirs(IMG_DIR, exist_ok=True)


def extract_pdf(pdf_file, category_name, slug):
    path = os.path.join(UPLOAD_DIR, pdf_file)
    doc = pymupdf.open(path)

    # Find key section start page
    key_page_idx = None
    for idx, page in enumerate(doc):
        if idx == 0:
            continue
        txt = page.get_text("text")
        if "Kunci Jawaban dan Penjelasan" in txt or "Kunci Jawaban" in txt:
            key_page_idx = idx
            break

    if key_page_idx is None:
        key_page_idx = len(doc)

    # Collect text lines and rendered images with global y-order from question pages
    # Each item: (page_idx, y0, kind, payload)
    items = []
    for p_idx in range(key_page_idx):
        page = doc[p_idx]
        # Get text lines with y0
        page_dict = page.get_text("dict")
        for block in page_dict.get("blocks", []):
            if block.get("type") != 0:
                continue
            for line in block.get("lines", []):
                y0 = line["bbox"][1]
                text = "".join(span["text"] for span in line.get("spans", [])).strip()
                if text:
                    items.append((p_idx, y0, "line", text))

        # Get rendered images
        seen_xrefs_on_page = set()
        for img in page.get_images(full=True):
            xref = img[0]
            if xref in seen_xrefs_on_page:
                continue
            rects = page.get_image_rects(xref)
            if not rects:
                continue
            seen_xrefs_on_page.add(xref)
            for r in rects:
                items.append((p_idx, r.y0, "image", (xref, p_idx)))

    # Sort all items by (page_idx, y0)
    items.sort(key=lambda x: (x[0], x[1]))

    # Parse questions sequentially
    questions = []
    current_q = None
    current_opt = None
    header_done = False

    q_start_re = re.compile(r"^(\d{1,3})\.\s+(.*)$")
    opt_re = re.compile(r"^([A-E])\.\s*(.*)$")

    for p_idx, y0, kind, payload in items:
        if kind == "image":
            xref, img_p_idx = payload
            if current_q is not None:
                pix = doc.extract_image(xref)
                ext = pix["ext"]
                fname = f"{slug}_q{current_q['nomor']}_p{img_p_idx+1}_{xref}.{ext}"
                fpath = os.path.join(IMG_DIR, fname)
                with open(fpath, "wb") as f:
                    f.write(pix["image"])
                img_url = f"/uploads/questions/{fname}"
                if img_url not in current_q["gambar"]:
                    current_q["gambar"].append(img_url)
            continue

        line = payload
        # Skip document header on page 0 before question 1
        if not header_done:
            m_q = q_start_re.match(line)
            if m_q and int(m_q.group(1)) == 1:
                header_done = True
            else:
                continue

        # Skip page numbers if standalone digits at bottom/top
        if re.match(r"^\d{1,2}$", line):
            continue

        m_q = q_start_re.match(line)
        if m_q:
            num = int(m_q.group(1))
            # Avoid false positives like "1. " inside a question if num doesn't advance reasonably
            expected_next = (current_q["nomor"] + 1) if current_q else 1
            if num == expected_next or (current_q is not None and num > current_q["nomor"] and num <= current_q["nomor"] + 3):
                if current_q is not None:
                    questions.append(current_q)
                current_q = {
                    "nomor": num,
                    "kategori": category_name,
                    "pertanyaan": m_q.group(2).strip(),
                    "pilihan": {},
                    "gambar": [],
                    "jawaban_benar": None,
                    "pembahasan": "Pembahasan belum tersedia",
                }
                current_opt = None
                continue

        if current_q is None:
            continue

        m_opt = opt_re.match(line)
        if m_opt:
            opt_letter = m_opt.group(1)
            opt_text = m_opt.group(2).strip()
            current_q["pilihan"][opt_letter] = opt_text
            current_opt = opt_letter
            continue

        # Continuation line
        if current_opt is not None:
            prev = current_q["pilihan"][current_opt]
            current_q["pilihan"][current_opt] = (prev + " " + line).strip() if prev else line
        else:
            current_q["pertanyaan"] = (current_q["pertanyaan"] + " " + line).strip()

    if current_q is not None:
        questions.append(current_q)

    # Parse key and explanation section
    key_lines = []
    for p_idx in range(key_page_idx, len(doc)):
        txt = doc[p_idx].get_text("text")
        for l in txt.split("\n"):
            l = l.strip()
            if l:
                key_lines.append(l)

    key_entries = {}
    cur_k_num = None
    cur_k_text = ""
    key_start_re = re.compile(r"^(\d{1,3})\.\s+([A-E]|-)\.?\s*(.*)$")

    in_keys = False
    for line in key_lines:
        if not in_keys:
            m = key_start_re.match(line)
            if m and int(m.group(1)) == 1:
                in_keys = True
            else:
                continue

        m = key_start_re.match(line)
        if m:
            num = int(m.group(1))
            if cur_k_num is None or (num > cur_k_num and num <= cur_k_num + 5):
                if cur_k_num is not None:
                    key_entries[cur_k_num] = cur_k_text.strip()
                cur_k_num = num
                cur_k_text = f"{m.group(2)}|{m.group(3).strip()}"
                continue

        if cur_k_num is not None:
            cur_k_text += " " + line

    if cur_k_num is not None:
        key_entries[cur_k_num] = cur_k_text.strip()

    # Attach keys and explanations to questions
    for q in questions:
        num = q["nomor"]
        if num in key_entries:
            raw = key_entries[num]
            letter, rest = raw.split("|", 1)
            letter = letter.strip()
            q["jawaban_benar"] = letter if letter in ["A", "B", "C", "D", "E"] else None
            if "—" in rest:
                parts = rest.split("—", 1)
                expl = parts[1].strip()
                if expl:
                    q["pembahasan"] = expl
            elif " - " in rest and len(rest.split(" - ", 1)[1]) > 15:
                # Some keys might use hyphen
                pass
        # Ensure all A-E keys exist
        for opt in ["A", "B", "C", "D", "E"]:
            if opt not in q["pilihan"]:
                q["pilihan"][opt] = ""

    # Deduplicate by (kategori, nomor)
    seen = set()
    deduped = []
    for q in questions:
        k = (q["kategori"], q["nomor"])
        if k not in seen:
            seen.add(k)
            deduped.append(q)

    return deduped


def main():
    all_questions = []
    summary = []
    global_id = 1
    for pdf_file, cat_name, slug in PDF_CONFIG:
        qs = extract_pdf(pdf_file, cat_name, slug)
        missing_key = sum(1 for q in qs if not q["jawaban_benar"])
        with_expl = sum(1 for q in qs if q["pembahasan"] != "Pembahasan belum tersedia")
        with_img = sum(1 for q in qs if len(q["gambar"]) > 0)
        for q in qs:
            q["id"] = global_id
            global_id += 1
            all_questions.append(q)
        summary.append({
            "kategori": cat_name,
            "total": len(qs),
            "missing_key": missing_key,
            "with_expl": with_expl,
            "with_img": with_img,
        })

    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(all_questions, f, ensure_ascii=False, indent=2)

    print(f"Total extracted: {len(all_questions)}")
    for s in summary:
        print(s)


if __name__ == "__main__":
    main()
