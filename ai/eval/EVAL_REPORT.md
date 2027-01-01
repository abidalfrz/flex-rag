# Laporan Evaluasi RAG — Guidebook Peserta Penambangan Data

- **Tanggal Evaluasi:** 2027-01-01T06:18:13.163473+00:00
- **Dokumen Uji:** `Guidebook Peserta Penambangan Data.pdf` (5 halaman, 6 chunk)
- **Model Generator:** `openai/gpt-oss-120b` | **Judge Model:** `openai/gpt-oss-20b`
- **Embedding:** `gemini-embedding-001` (`dim=768`) | **Vector DB:** Pinecone + SQLite FTS5 BM25 (RRF)
- **Jumlah Pertanyaan Uji:** 14 (13 answerable + 1 anti-hallucination)

## Ringkasan Metrik Utama

| Metrik | Skor | Keterangan |
| :--- | :---: | :--- |
| **Recall@5** | **100.00%** | Proporsi pertanyaan *answerable* yang chunk jawabannya masuk Top-5 |
| **MRR (Mean Reciprocal Rank)** | **0.9231** | Rata-rata `1 / rank` posisi pertama chunk relevan (maks. `1.0000`) |
| **Faithfulness (Groundedness)** | **100.00%** | Rata-rata skor kepatuhan jawaban terhadap konteks hasil retrieval (LLM-as-a-Judge) |

## Hasil Detail per Pertanyaan

| ID | Pertanyaan | Target Hal. | Top-5 Hal. | Rank | Recall@5 | MRR | Faithfulness | Verdict |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Q01 | Kapan batas akhir pengumpulan Draft Karya awal dan ke link mana pengumpulannya? | 2 | 2, 4, 3, 1, 5 | 1 | 1 | 1.00 | 1.00 | `faithful` |
| Q02 | Di mana peserta bisa mengakses template untuk Draft Karya? | 2 | 2, 4, 1, 3, 5 | 1 | 1 | 1.00 | 1.00 | `faithful` |
| Q03 | Kapan kegiatan Sharing Session dan Workshop dilaksanakan dan apa materinya? | 1, 2 | 2, 1, 3, 4, 5 | 1 | 1 | 1.00 | 1.00 | `faithful` |
| Q04 | Kapan jadwal Cross Eval I dan berapa tim yang diseleksi pada tahap tersebut? | 1 | 1, 2, 4, 3, 5 | 1 | 1 | 1.00 | 1.00 | `faithful` |
| Q05 | Berapa jumlah tim yang terpilih setelah Cross Eval II untuk dikirim ke Tingkat Nasional? | 1 | 2, 1, 3, 5, 4 | 2 | 1 | 0.50 | 1.00 | `faithful` |
| Q06 | Apa saja kriteria dan bobot penilaian pada Cross Eval I & II? | 2 | 2, 1, 5, 2, 4 | 1 | 1 | 1.00 | 1.00 | `faithful` |
| Q07 | Apa ketentuan format dan batas ukuran file untuk Surat Pernyataan di Babak Penyisihan? | 3 | 3, 4, 5, 2, 1 | 1 | 1 | 1.00 | 1.00 | `faithful` |
| Q08 | Apa tema Technical Report pada Babak Penyisihan Gemastik XIX? | 3 | 4, 3, 2, 1, 5 | 2 | 1 | 0.50 | 1.00 | `faithful` |
| Q09 | Apakah peserta diperbolehkan menggunakan Generative AI dalam penelitian dan penulisan Technical Report? | 4 | 4, 3, 2, 1, 5 | 1 | 1 | 1.00 | 1.00 | `faithful` |
| Q10 | Bagaimana format penamaan file dan batas ukuran maksimal Technical Report babak penyisihan? | 4 | 4, 3, 5, 2, 1 | 1 | 1 | 1.00 | 1.00 | `faithful` |
| Q11 | Berapa lama waktu yang diberikan kepada peserta di Babak Final untuk membangun dan mengevaluasi model? | 4 | 4, 5, 2, 1, 3 | 1 | 1 | 1.00 | 1.00 | `faithful` |
| Q12 | Apa saja berkas yang harus ada di dalam file zip/rar deliverables penyelesaian kasus Babak Final? | 5 | 5, 4, 3, 1, 2 | 1 | 1 | 1.00 | 1.00 | `faithful` |
| Q13 | Apa saja kriteria dan bobot penilaian pada Babak Final? | 5 | 5, 4, 2, 2, 1 | 1 | 1 | 1.00 | 1.00 | `faithful` |
| Q14 | Berapa nominal hadiah uang tunai untuk Juara 1 Divisi Data Mining Gemastik XIX? | N/A (OOS) | 1, 4, 2, 3, 5 | - | N/A | N/A | 1.00 | `faithful` |

## Catatan Jawaban & Evaluasi Faithfulness

### Q01 — Kapan batas akhir pengumpulan Draft Karya awal dan ke link mana pengumpulannya?
- **Jawaban RAG:** Batas akhir pengumpulan **Draft Karya awal** adalah **Minggu, 28 Juni 2026 pukul 23.59 WIB**, dan pengumpulannya dilakukan melalui tautan **its.id/DraftDatMinGemastik26**. [Guidebook Peserta Penambangan Data.pdf, p. 2]
- **Alasan Judge (`faithful`, 1.00):** The assistant’s answer directly quotes the date and link for the draft submission from the retrieved context, with no additional or unsupported information.

### Q02 — Di mana peserta bisa mengakses template untuk Draft Karya?
- **Jawaban RAG:** Peserta dapat mengunduh template Draft Karya melalui tautan **its.id/TemplateDatMinGemastik26** [Guidebook Peserta Penambangan Data.pdf, p. 2].
- **Alasan Judge (`faithful`, 1.00):** The assistant’s answer directly cites the exact URL provided in the retrieved context and does not add any unsupported information. It accurately reflects the content of the context.

### Q03 — Kapan kegiatan Sharing Session dan Workshop dilaksanakan dan apa materinya?
- **Jawaban RAG:** Kegiatan **Sharing Session dan Workshop** dilaksanakan pada **Rabu, 1 Juli 2026**.  
Materinya meliputi:

* **Materi dasar tentang data mining** serta **kepenulisan** (penulisan laporan/karya).  
* Sesi berbagi (sharing session) yang dipandu bersama **finalis** kompetisi.

**Sumber:**  
- [Guidebook Peserta Penambangan Data.pdf, p. 2] – menyebutkan tanggal 1 Juli 2026 untuk Sharing Session dan Workshop.  
- [Guidebook Peserta Penambangan Data.pdf, p. 1] – menjelaskan bahwa materi dasar yang dibahas adalah data mining dan kepenulisan, serta adanya sharing session bersama finalis.
- **Alasan Judge (`faithful`, 1.00):** All factual claims in the answer are directly supported by the retrieved context. The answer states the date (Rabu, 1 Juli 2026) and the material (materi dasar tentang data mining serta kepenulisan, sharing session bersama finalis), which are explicitly mentioned in the context. No additional or contradictory information is present.

### Q04 — Kapan jadwal Cross Eval I dan berapa tim yang diseleksi pada tahap tersebut?
- **Jawaban RAG:** Jadwal **Cross Eval I** berlangsung pada **6‑10 Juli 2026**, dan pada tahap tersebut **dipilih menjadi 20 tim** untuk melanjutkan ke tahap berikutnya【Guidebook Peserta Penambangan Data.pdf, p. 1】.
- **Alasan Judge (`faithful`, 1.00):** The assistant’s answer states that Cross Eval I is scheduled from 6‑10 July 2026 and that 20 teams are selected, which directly matches the information in the retrieved context (page 1). No additional or unsupported claims are made.

### Q05 — Berapa jumlah tim yang terpilih setelah Cross Eval II untuk dikirim ke Tingkat Nasional?
- **Jawaban RAG:** Setelah tahap Cross Eval II, **sebanyak 10 tim** terpilih akan dikirimkan untuk mengikuti babak penyisihan di Tingkat Nasional【Guidebook Peserta Penambangan Data.pdf, p. 1】.
- **Alasan Judge (`faithful`, 1.00):** The answer states that 10 teams were selected after Cross Eval II, which is directly supported by the retrieved context that says "seleksi menjadi 10 tim" and "Sejumlah 10 tim yang terpilih akan dikirimkan untuk mengikuti babak penyisihan di Tingkat Nasional". No unsupported claims are made.

### Q06 — Apa saja kriteria dan bobot penilaian pada Cross Eval I & II?
- **Jawaban RAG:** Berikut adalah kriteria penilaian beserta bobotnya yang digunakan pada **Cross Eval I & II**:

| No | Kriteria | Bobot |
|----|----------|-------|
| 1 | Keaslian (pengujian terhadap plagiarisme) | 20 % |
| 2 | Kebaruan dataset atau metode | 20 % |
| 3 | Manfaat | 20 % |
| 4 | Kejelasan tulisan | 20 % |
| 5 | Kelengkapan laporan (setiap bagian tulisan lengkap) | 20 % |

Sumber: [Guidebook Peserta Penambangan Data.pdf, p. 2] (dua bagian yang memuat tabel kriteria).
- **Alasan Judge (`faithful`, 1.00):** The assistant’s answer lists exactly the five criteria and their 20% weights as presented in the retrieved context, with no additional or unsupported information.

### Q07 — Apa ketentuan format dan batas ukuran file untuk Surat Pernyataan di Babak Penyisihan?
- **Jawaban RAG:** Format Surat Pernyataan pada babak penyisihan harus berupa file PDF, dan ukuran file tidak boleh melebihi **2 MB**【Guidebook Peserta Penambangan Data.pdf, p. 3】.
- **Alasan Judge (`faithful`, 1.00):** The assistant’s answer states that the Surat Pernyataan must be a PDF and not exceed 2 MB, which is exactly what the retrieved context says. No additional or unsupported claims are made.

### Q08 — Apa tema Technical Report pada Babak Penyisihan Gemastik XIX?
- **Jawaban RAG:** Tema Technical Report pada Babak Penyisihan Gemastik XIX adalah **“Penambangan Data untuk Peningkatan TIK menuju Kemandirian Bangsa”**【Guidebook Peserta Penambangan Data.pdf, p. 3】.
- **Alasan Judge (`faithful`, 1.00):** The assistant’s answer directly quotes the theme stated in the retrieved context (p. 3) and does not add any unsupported information.

### Q09 — Apakah peserta diperbolehkan menggunakan Generative AI dalam penelitian dan penulisan Technical Report?
- **Jawaban RAG:** Ya. Peserta **diperbolehkan** menggunakan Generative AI (bersama tools, library, atau framework) dalam proses penelitian — sebagaimana tercantum pada poin d di halaman 4 dokumen [Guidebook Peserta Penambangan Data.pdf, p. 4].

Namun, **Technical Report tidak boleh merupakan hasil dari Generative AI**. Pada poin e halaman 4 dinyatakan bahwa Technical Report harus merupakan karya asli yang belum pernah dipublikasikan dan **bukan hasil dari Generative AI** [Guidebook Peserta Penambangan Data.pdf, p. 4].

Jadi, penggunaan Generative AI diperbolehkan untuk riset, tetapi penulisan Technical Report harus dilakukan secara manual tanpa mengandalkan output Generative AI.
- **Alasan Judge (`faithful`, 1.00):** The assistant’s answer accurately reflects the retrieved context: it states that participants may use Generative AI in research (supported by point d) and that Technical Reports must not be generated by Generative AI (supported by point e). No additional or unsupported claims are made.

### Q10 — Bagaimana format penamaan file dan batas ukuran maksimal Technical Report babak penyisihan?
- **Jawaban RAG:** Format penamaan file Technical Report untuk babak penyisihan harus menggunakan pola:

**“GEMASTIK XIX Penambangan Data - <ID Tim> - <Nama Tim> - <Judul Karya>.pdf”**

dan ukuran file tidak boleh melebihi **10 MB**.  

Sumber: [Guidebook Peserta Penambangan Data.pdf, p. 4]
- **Alasan Judge (`faithful`, 1.00):** The assistant’s answer directly quotes the file naming format and size limit from the retrieved context, with no additional or unsupported claims.

### Q11 — Berapa lama waktu yang diberikan kepada peserta di Babak Final untuk membangun dan mengevaluasi model?
- **Jawaban RAG:** Peserta diberikan **5 jam** untuk membangun model dan melakukan evaluasi model pada Babak Final. [Guidebook Peserta Penambangan Data.pdf, p. 4]
- **Alasan Judge (`faithful`, 1.00):** The assistant’s answer directly quotes the retrieved context stating that participants are given 5 hours to build and evaluate the model. No additional or unsupported claims are made.

### Q12 — Apa saja berkas yang harus ada di dalam file zip/rar deliverables penyelesaian kasus Babak Final?
- **Jawaban RAG:** Berkas‑berkas yang harus dimasukkan ke dalam file **zip/rar** deliverables penyelesaian kasus pada Babak Final meliputi:

1. **Berkas dokumentasi pengembangan model** penyelesaian kasus penambangan data.  
2. **Berkas source code** yang digunakan untuk membangun model.  
3. **Berkas PPT presentasi tim** yang akan dipresentasikan kepada juri.  

Sumber: [Guidebook Peserta Penambangan Data.pdf, p. 5]
- **Alasan Judge (`faithful`, 1.00):** The assistant’s answer lists exactly the three file types specified in the retrieved context (documentation, source code, PPT) and does not add any unsupported information. It correctly cites the source. Therefore it is fully faithful.

### Q13 — Apa saja kriteria dan bobot penilaian pada Babak Final?
- **Jawaban RAG:** Berikut adalah kriteria penilaian pada **Babak Final** beserta bobot masing‑masing:

| No | Kriteria | Bobot |
|----|----------|-------|
| 1 | Nilai babak penyisihan | 20 % |
| 2 | Skor kinerja (leaderboard) | 30 % |
| 3 | Ketepatan metode | 25 % |
| 4 | Kejelasan dan kelengkapan presentasi | 25 % |

Sumber: [Guidebook Peserta Penambangan Data.pdf, p. 5]
- **Alasan Judge (`faithful`, 1.00):** The assistant’s answer lists exactly the four criteria and their weights as presented in the retrieved context, with no additional or unsupported claims. The source reference matches the context page. Therefore the answer is fully grounded.

### Q14 — Berapa nominal hadiah uang tunai untuk Juara 1 Divisi Data Mining Gemastik XIX?
- **Jawaban RAG:** Informasi mengenai nominal hadiah uang tunai untuk Juara 1 Divisi Data Mining Gemastik XIX tidak terdapat dalam dokumen yang diunggah. [Guidebook Peserta Penambangan Data.pdf, p. 1‑5]
- **Alasan Judge (`faithful`, 1.00):** The assistant correctly states that the retrieved context does not contain any information about the cash prize amount for the winner. No factual claim is made beyond that, and the answer is consistent with the provided context.
