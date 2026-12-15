"""Contextual, semantically chunked TF-IDF RAG over verified open-access papers.

Pipeline:
1. Section split on ``##`` headings.
2. Semantic (variable-size) chunking: sentences are grouped while neighbouring
   sentences stay on-topic (TF-IDF cosine >= SEMANTIC_BREAK) and the chunk is
   under MAX_CHUNK_CHARS; a topic shift starts a new chunk.
3. Contextual retrieval (Anthropic-style): every chunk is indexed with a short
   context header naming its paper, section and the paper's key terms, so a
   chunk such as "it reduced hexanal" is still found by "soy off-flavour".
4. Hybrid scoring: contextual-chunk TF-IDF cosine blended with exact
   keyword overlap, then diversity across papers.
"""

from __future__ import annotations

import re
from functools import lru_cache
from pathlib import Path

import numpy as np
from pydantic import BaseModel
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from backend.core.data import DATA_DIR

PAPERS_DIR = DATA_DIR / "papers"


class PaperChunk(BaseModel):
    doc_id: str
    context: str = ""
    filename: str
    title: str
    citation: str
    pmcid: str | None = None
    doi: str | None = None
    url: str | None = None
    section: str
    text: str


class RagHit(BaseModel):
    filename: str
    title: str
    citation: str
    pmcid: str | None = None
    doi: str | None = None
    url: str | None = None
    section: str
    excerpt: str
    score: float
    context: str = ""


def _parse_paper(path: Path) -> list[PaperChunk]:
    sections = _parse_sections(path)
    out: list[PaperChunk] = []
    for sec in sections:
        for i, piece in enumerate(semantic_chunks(sec.text)):
            out.append(sec.model_copy(update={"doc_id": f"{sec.doc_id}#{i}", "text": piece}))
    return out


def _parse_sections(path: Path) -> list[PaperChunk]:
    raw = path.read_text(encoding="utf-8")
    lines = raw.splitlines()
    title = path.stem
    citation = ""
    pmcid = None
    doi = None
    url = None

    for line in lines[:12]:
        if line.startswith("# "):
            title = line[2:].strip()
        elif "**Citation:**" in line:
            citation = line.split("**Citation:**", 1)[1].strip()
        elif "**PMCID:**" in line:
            pmcid = line.split("**PMCID:**", 1)[1].strip()
        elif "**DOI:**" in line:
            doi = line.split("**DOI:**", 1)[1].strip().strip("`")
        elif "**URL:**" in line:
            url = line.split("**URL:**", 1)[1].strip()

    # Split into section-level chunks around ## headings
    chunks: list[PaperChunk] = []
    cur_section = "Overview"
    cur_buf: list[str] = []

    for line in lines:
        if line.startswith("## "):
            body = "\n".join(cur_buf).strip()
            if len(body) > 40 and cur_section != "Overview":
                chunks.append(
                    PaperChunk(
                        doc_id=f"{path.stem}::{cur_section}",
                        filename=path.name,
                        title=title,
                        citation=citation,
                        pmcid=pmcid,
                        doi=doi,
                        url=url,
                        section=cur_section,
                        text=body,
                    )
                )
            cur_section = line[3:].strip()
            cur_buf = []
        else:
            if not line.startswith("# ") and not line.startswith("- **"):
                cur_buf.append(line)

    tail = "\n".join(cur_buf).strip()
    if len(tail) > 40:
        chunks.append(
            PaperChunk(
                doc_id=f"{path.stem}::{cur_section}",
                filename=path.name,
                title=title,
                citation=citation,
                pmcid=pmcid,
                doi=doi,
                url=url,
                section=cur_section,
                text=tail,
            )
        )
    return chunks


SEMANTIC_BREAK = 0.08
MAX_CHUNK_CHARS = 700
MIN_CHUNK_CHARS = 160
_SENT = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9(])")


def _sentences(text: str) -> list[str]:
    out: list[str] = []
    for para in re.split(r"\n\s*\n", text):
        para = " ".join(line.strip() for line in para.splitlines()).strip()
        if para:
            out.extend(s.strip() for s in _SENT.split(para) if s.strip())
    return out


def semantic_chunks(text: str) -> list[str]:
    """Group sentences into variable-size chunks, breaking at topic shifts."""
    sents = _sentences(text)
    if len(sents) <= 1:
        return [text.strip()] if text.strip() else []
    try:
        vec = TfidfVectorizer(stop_words="english").fit_transform(sents)
        sims = [float(cosine_similarity(vec[i], vec[i + 1])[0, 0]) for i in range(len(sents) - 1)]
    except ValueError:  # only stop words
        sims = [1.0] * (len(sents) - 1)
    chunks: list[str] = []
    cur = [sents[0]]
    for i, sent in enumerate(sents[1:]):
        size = sum(len(x) for x in cur)
        shift = sims[i] < SEMANTIC_BREAK and size >= MIN_CHUNK_CHARS
        if shift or size + len(sent) > MAX_CHUNK_CHARS:
            chunks.append(" ".join(cur))
            cur = []
        cur.append(sent)
    chunks.append(" ".join(cur))
    # fold a tiny trailing chunk into its neighbour
    if len(chunks) > 1 and len(chunks[-1]) < MIN_CHUNK_CHARS // 2:
        last = chunks.pop()
        chunks[-1] += " " + last
    return chunks


def _contextualize(chunks: list[PaperChunk]) -> list[PaperChunk]:
    """Attach a context header per chunk: paper, section and the paper's key terms."""
    by_paper: dict[str, list[PaperChunk]] = {}
    for c in chunks:
        by_paper.setdefault(c.filename, []).append(c)
    docs = {f: " ".join(c.text for c in cs) for f, cs in by_paper.items()}
    vec = TfidfVectorizer(stop_words="english", max_features=3000)
    mat = vec.fit_transform(list(docs.values()))
    terms = vec.get_feature_names_out()
    keywords: dict[str, list[str]] = {}
    for row, f in enumerate(docs):
        weights = mat[row].toarray().ravel()
        keywords[f] = [terms[i] for i in weights.argsort()[::-1][:6] if weights[i] > 0]
    out = []
    for c in chunks:
        ctx = (
            f"This passage is from '{c.title}'"
            + (f" ({c.citation})" if c.citation else "")
            + f", section '{c.section}'. The paper is about: {', '.join(keywords[c.filename])}."
        )
        out.append(c.model_copy(update={"context": ctx}))
    return out


class LiteratureIndex:
    def __init__(self, chunks: list[PaperChunk]):
        self.chunks = chunks
        corpus = [f"{c.context} {c.text}" for c in chunks]
        self.vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), max_features=4000)
        self.matrix = self.vectorizer.fit_transform(corpus)
        analyze = self.vectorizer.build_analyzer()
        self.terms = [set(analyze(c.text)) for c in chunks]

    def search(self, query: str, top_k: int = 4) -> list[RagHit]:
        clean_q = re.sub(r"[^\w\s+-]", " ", query).strip() or "plant protein meat analogue texture"
        q_vec = self.vectorizer.transform([clean_q])
        dense = cosine_similarity(q_vec, self.matrix).flatten()
        q_terms = set(self.vectorizer.build_analyzer()(clean_q))
        overlap = [
            len(q_terms & t) / max(len(q_terms), 1) for t in self.terms
        ]
        sims = 0.8 * dense + 0.2 * np.asarray(overlap)
        ranked_indices = sims.argsort()[::-1]

        hits: list[RagHit] = []
        seen_files: set[str] = set()
        for idx in ranked_indices:
            chunk = self.chunks[int(idx)]
            score = float(sims[int(idx)])
            # Prefer diversity across distinct papers on first pass
            if chunk.filename in seen_files and len(hits) + 1 < top_k:
                continue
            seen_files.add(chunk.filename)
            hits.append(
                RagHit(
                    filename=chunk.filename,
                    title=chunk.title,
                    citation=chunk.citation,
                    pmcid=chunk.pmcid,
                    doi=chunk.doi,
                    url=chunk.url,
                    section=chunk.section,
                    excerpt=chunk.text[:480] + ("..." if len(chunk.text) > 480 else ""),
                    score=round(score, 3),
                    context=chunk.context,
                )
            )
            if len(hits) >= top_k:
                break
        return hits


@lru_cache(maxsize=1)
def get_literature_index() -> LiteratureIndex:
    chunks: list[PaperChunk] = []
    for path in sorted(PAPERS_DIR.glob("*.md")):
        chunks.extend(_parse_paper(path))
    if not chunks:
        raise RuntimeError(f"No scientific paper files found in {PAPERS_DIR}")
    return LiteratureIndex(_contextualize(chunks))


def search_literature(query: str, top_k: int = 4) -> list[RagHit]:
    return get_literature_index().search(query, top_k=top_k)


def list_all_papers() -> list[dict[str, str | None]]:
    seen: dict[str, dict[str, str | None]] = {}
    for c in get_literature_index().chunks:
        if c.filename not in seen:
            seen[c.filename] = {
                "filename": c.filename,
                "title": c.title,
                "citation": c.citation,
                "pmcid": c.pmcid,
                "doi": c.doi,
                "url": c.url,
            }
    return list(seen.values())
