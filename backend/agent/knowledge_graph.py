"""Food-science knowledge graph in Kùzu (embedded graph database) and Graph RAG.

Nodes:  Food, AminoAcid, Paper, Chunk
Edges:  (Food)-[SUPPLIES {ratio}]->(AminoAcid)      amino acid vs FAO 2013 reference (1.0 = meets it)
        (Food)-[LIMITED_IN {ratio}]->(AminoAcid)    the food's lowest-scoring amino acid, when below 1.0
        (Food)-[COMPLEMENTS {amino}]->(Food)        the other food is rich (>= 1.2) where this one is limited
        (Chunk)-[IN_PAPER]->(Paper)
        (Chunk)-[MENTIONS_FOOD]->(Food), (Chunk)-[MENTIONS_AA]->(AminoAcid)

Graph RAG: foods and amino acids named in a question are found in the graph;
passages that mention them, or the foods that complement them, get a retrieval
boost, and the graph's facts (limiting amino acid, complementary foods) are
returned beside the passages.
"""

from __future__ import annotations

import re
import threading
from functools import lru_cache

import kuzu

from backend.core.data import ESSENTIAL_AMINO_ACIDS, list_plant_ingredients, load_reference_patterns

AA_NAMES = {
    "his": ("Histidine", ["histidine"]),
    "ile": ("Isoleucine", ["isoleucine"]),
    "leu": ("Leucine", ["leucine"]),
    "lys": ("Lysine", ["lysine"]),
    "met_cys": ("Methionine + cysteine", ["methionine", "cysteine", "sulfur amino", "sulphur amino", "saa"]),
    "phe_tyr": ("Phenylalanine + tyrosine", ["phenylalanine", "tyrosine", "aromatic amino"]),
    "thr": ("Threonine", ["threonine"]),
    "trp": ("Tryptophan", ["tryptophan"]),
    "val": ("Valine", ["valine"]),
}

FOOD_ALIASES = {
    "red_lentil": ["lentil", "masoor", "মসুর"],
    "chickpea": ["chickpea", "chola", "ছোলা"],
    "mung_bean": ["mung", "moong", "মুগ"],
    "black_gram": ["black gram", "mashkalai", "urad", "মাষকলাই"],
    "soybean_dry": ["soy", "soybean", "soya bean", "soy bean", "সয়াবিন"],
    "soy_tvp": ["tvp", "textured vegetable protein", "soy protein", "soya chunk", "বড়ি"],
    "white_rice": ["rice", "চাল", "ভাত"],
    "wheat_atta": ["wheat", "atta", "আটা", "ruti"],
    "peanut": ["peanut", "groundnut", "চিনাবাদাম"],
    "sesame_seed": ["sesame", "til", "তিল"],
    "oyster_mushroom": ["mushroom", "pleurotus", "oyster", "মাশরুম"],
    "green_jackfruit": ["jackfruit", "কাঁঠাল"],
    "jackfruit_seed": ["jackfruit seed", "বিচি"],
    "moringa_leaf": ["moringa", "sajna", "সজনে"],
}

RICH = 1.2


def _mentions(text: str, words: list[str]) -> bool:
    low = text.lower()
    return any(re.search(rf"(?<![a-z]){re.escape(w)}", low) for w in words)


class KnowledgeGraph:
    def __init__(self) -> None:
        self.db = kuzu.Database(":memory:")
        self.con = kuzu.Connection(self.db)
        self.lock = threading.Lock()
        self._schema()
        self._load()

    def q(self, cypher: str, params: dict | None = None) -> list[list]:
        with self.lock:
            res = self.con.execute(cypher, params or {})
            rows = []
            while res.has_next():
                rows.append(res.get_next())
            return rows

    def _schema(self) -> None:
        for stmt in [
            "CREATE NODE TABLE Food(id STRING, name STRING, category STRING, PRIMARY KEY(id))",
            "CREATE NODE TABLE AminoAcid(code STRING, name STRING, PRIMARY KEY(code))",
            "CREATE NODE TABLE Paper(file STRING, title STRING, citation STRING, PRIMARY KEY(file))",
            "CREATE NODE TABLE Chunk(idx INT64, section STRING, PRIMARY KEY(idx))",
            "CREATE REL TABLE SUPPLIES(FROM Food TO AminoAcid, ratio DOUBLE)",
            "CREATE REL TABLE LIMITED_IN(FROM Food TO AminoAcid, ratio DOUBLE)",
            "CREATE REL TABLE COMPLEMENTS(FROM Food TO Food, amino STRING)",
            "CREATE REL TABLE IN_PAPER(FROM Chunk TO Paper)",
            "CREATE REL TABLE MENTIONS_FOOD(FROM Chunk TO Food)",
            "CREATE REL TABLE MENTIONS_AA(FROM Chunk TO AminoAcid)",
        ]:
            self.con.execute(stmt)

    def _load(self) -> None:
        from backend.agent.rag import get_literature_index  # local import: rag imports this module lazily

        ref = load_reference_patterns()["fao_2013_diaas"].aa_dict()
        foods = list_plant_ingredients()
        for code, (name, _) in AA_NAMES.items():
            self.con.execute("CREATE (:AminoAcid {code: $c, name: $n})", {"c": code, "n": name})
        ratios = {f.id: {aa: getattr(f, aa) / ref[aa] for aa in ESSENTIAL_AMINO_ACIDS} for f in foods}
        for f in foods:
            self.con.execute("CREATE (:Food {id: $i, name: $n, category: $c})", {"i": f.id, "n": f.name, "c": f.category})
            for aa, r in ratios[f.id].items():
                self.con.execute(
                    "MATCH (f:Food {id: $f}), (a:AminoAcid {code: $a}) CREATE (f)-[:SUPPLIES {ratio: $r}]->(a)",
                    {"f": f.id, "a": aa, "r": round(r, 3)},
                )
            low = min(ratios[f.id], key=ratios[f.id].get)
            if ratios[f.id][low] < 1.0:
                self.con.execute(
                    "MATCH (f:Food {id: $f}), (a:AminoAcid {code: $a}) CREATE (f)-[:LIMITED_IN {ratio: $r}]->(a)",
                    {"f": f.id, "a": low, "r": round(ratios[f.id][low], 3)},
                )
                for g in foods:
                    if g.id != f.id and ratios[g.id][low] >= RICH:
                        self.con.execute(
                            "MATCH (a:Food {id: $a}), (b:Food {id: $b}) CREATE (a)-[:COMPLEMENTS {amino: $x}]->(b)",
                            {"a": f.id, "b": g.id, "x": low},
                        )

        idx = get_literature_index()
        for file, title, citation in {(c.filename, c.title, c.citation) for c in idx.chunks}:
            self.con.execute("CREATE (:Paper {file: $f, title: $t, citation: $c})", {"f": file, "t": title, "c": citation})
        for i, c in enumerate(idx.chunks):
            self.con.execute("CREATE (:Chunk {idx: $i, section: $s})", {"i": i, "s": c.section})
            self.con.execute("MATCH (c:Chunk {idx: $i}), (p:Paper {file: $f}) CREATE (c)-[:IN_PAPER]->(p)", {"i": i, "f": c.filename})
            text = f"{c.title} {c.text}"
            for fid, words in FOOD_ALIASES.items():
                if fid in ratios and _mentions(text, words):
                    self.con.execute("MATCH (c:Chunk {idx: $i}), (f:Food {id: $f}) CREATE (c)-[:MENTIONS_FOOD]->(f)", {"i": i, "f": fid})
            for code, (_, words) in AA_NAMES.items():
                if _mentions(text, words):
                    self.con.execute("MATCH (c:Chunk {idx: $i}), (a:AminoAcid {code: $a}) CREATE (c)-[:MENTIONS_AA]->(a)", {"i": i, "a": code})

    # ------------------------------------------------------------------ queries

    def entities(self, query: str) -> tuple[list[str], list[str]]:
        foods = [fid for fid, words in FOOD_ALIASES.items() if _mentions(query, words)]
        aas = [code for code, (_, words) in AA_NAMES.items() if _mentions(query, words)]
        return foods, aas

    def boosts(self, query: str) -> tuple[dict[int, float], list[str]]:
        """Chunk boosts (1.0 direct mention, 0.5 via a complementary food) and graph facts."""
        foods, aas = self.entities(query)
        boost: dict[int, float] = {}
        facts: list[str] = []
        if foods:
            for (i,) in self.q("MATCH (c:Chunk)-[:MENTIONS_FOOD]->(f:Food) WHERE f.id IN $ids RETURN c.idx", {"ids": foods}):
                boost[i] = max(boost.get(i, 0), 1.0)
            for name, aa, ratio in self.q(
                "MATCH (f:Food)-[l:LIMITED_IN]->(a:AminoAcid) WHERE f.id IN $ids RETURN f.name, a.name, l.ratio", {"ids": foods}
            ):
                facts.append(f"{name} is limited in {aa.lower()} ({round(ratio * 100)}% of the FAO 2013 reference).")
            pairs = self.q(
                "MATCH (f:Food)-[r:COMPLEMENTS]->(g:Food) WHERE f.id IN $ids RETURN f.name, g.id, g.name, r.amino", {"ids": foods}
            )
            partners: dict[str, list[str]] = {}
            for fname, gid, gname, _ in pairs:
                partners.setdefault(fname, []).append(gname)
                for (i,) in self.q("MATCH (c:Chunk)-[:MENTIONS_FOOD]->(g:Food {id: $g}) RETURN c.idx", {"g": gid}):
                    boost[i] = max(boost.get(i, 0), 0.5)
            for fname, names in partners.items():
                facts.append(f"{fname} is complemented by: {', '.join(sorted(names)[:5])}.")
        if aas:
            for (i,) in self.q("MATCH (c:Chunk)-[:MENTIONS_AA]->(a:AminoAcid) WHERE a.code IN $ids RETURN c.idx", {"ids": aas}):
                boost[i] = max(boost.get(i, 0), 1.0)
            for aname, fname, ratio in self.q(
                "MATCH (f:Food)-[s:SUPPLIES]->(a:AminoAcid) WHERE a.code IN $ids AND s.ratio >= $rich "
                "RETURN a.name, f.name, s.ratio ORDER BY s.ratio DESC LIMIT 4",
                {"ids": aas, "rich": RICH},
            ):
                facts.append(f"{fname} is rich in {aname.lower()} ({round(ratio * 100)}% of reference).")
        return boost, facts

    def food_profile(self, food_id: str) -> dict:
        """A food's amino-acid profile vs the FAO reference, its limit, its partners and the papers on it."""
        found = self.q("MATCH (f:Food {id: $f}) RETURN f.name, f.category", {"f": food_id})
        if not found:
            raise ValueError(f"Unknown food id {food_id}")
        name, category = found[0]
        supplies = {
            code: round(r, 2)
            for code, r in self.q("MATCH (:Food {id: $f})-[s:SUPPLIES]->(a:AminoAcid) RETURN a.code, s.ratio", {"f": food_id})
        }
        limit = self.q("MATCH (:Food {id: $f})-[l:LIMITED_IN]->(a:AminoAcid) RETURN a.name, l.ratio", {"f": food_id})
        partners = self.q(
            "MATCH (:Food {id: $f})-[r:COMPLEMENTS]->(g:Food) RETURN g.id, g.name, r.amino ORDER BY g.name", {"f": food_id}
        )
        papers = self.q(
            "MATCH (:Food {id: $f})<-[:MENTIONS_FOOD]-(:Chunk)-[:IN_PAPER]->(p:Paper) RETURN DISTINCT p.title, p.citation",
            {"f": food_id},
        )
        return {
            "id": food_id,
            "name": name,
            "category": category,
            "amino_acid_vs_reference": supplies,
            "limiting": {"amino_acid": limit[0][0], "ratio": round(limit[0][1], 2)} if limit else None,
            "complemented_by": [{"id": gid, "name": gname} for gid, gname, _ in partners],
            "papers": [{"title": t, "citation": c} for t, c in papers],
        }

    def stats(self) -> dict[str, int]:
        out = {}
        for label in ["Food", "AminoAcid", "Paper", "Chunk"]:
            out[label] = self.q(f"MATCH (n:{label}) RETURN count(n)")[0][0]
        for rel in ["SUPPLIES", "LIMITED_IN", "COMPLEMENTS", "IN_PAPER", "MENTIONS_FOOD", "MENTIONS_AA"]:
            out[rel] = self.q(f"MATCH ()-[r:{rel}]->() RETURN count(r)")[0][0]
        return out


@lru_cache(maxsize=1)
def get_graph() -> KnowledgeGraph:
    return KnowledgeGraph()
