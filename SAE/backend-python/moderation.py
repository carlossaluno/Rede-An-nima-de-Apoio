"""Filtro de convivência. Os sinais de risco são independentes dos bloqueios."""
import re
import unicodedata
from dataclasses import dataclass


def normalizar(texto):
    texto = unicodedata.normalize("NFKD", texto.casefold())
    texto = "".join(c for c in texto if unicodedata.category(c) not in {"Mn", "Cf"})
    texto = texto.translate(str.maketrans("013457@$", "oleastas"))
    texto = re.sub(r"\b(?:[a-z][.\-_*! ]+){2,}[a-z]\b",
                   lambda m: re.sub(r"[^a-z]", "", m.group()), texto)
    return re.sub(r"[^a-z]+", " ", texto).strip()


ABUSO = re.compile(
    r"\b(?:idiotas?|imbeci[ls]|otari[oa]s?|burr[oa]s?|vadias?|vagabund[oa]s?|"
    r"retardad[oa]s?|merda|caralho|porra|fdp|puta|filh[oa] da puta|vai se foder|"
    r"vai tomar no cu|macaco imundo|volte para seu pais|"
    r"(?:odeio|morte aos) (?:gays|negros|judeus|imigrantes)|"
    r"(?:vou|quero) te (?:matar|bater|machucar|estuprar)|"
    r"(?:manda|mande|envie) (?:uma |seus? )?nudes?|"
    r"(?:qual e|me passa|me diga) (?:o |a )?seu (?:cpf|telefone|endereco|whatsapp))\b"
)
RISCO = re.compile(
    r"\b(?:suicid\w*|me matar|me mato|me cortei|me corto|me cortar|me machucar|"
    r"automutil\w*|quero morrer|queria morrer|vou morrer|tirar (?:a )?(?:minha|propria) vida|"
    r"acabar com (?:a )?minha vida|sumir para sempre|"
    r"nao (?:quero|aguento) (?:mais )?viver|"
    r"(?:ameacou|quer|vai) me matar|me (?:ameacaram|agrediram|bateram|estupro|estuprou)|"
    r"sofro violencia|estou em perigo|risco de vida|estou sendo agredid[oa])\b"
)
# Indícios explícitos de risco à própria vida. Nunca bloqueiam desabafos por si só.
CRITICO = re.compile(
    r"\b(?:me matar|me mato|me suicidar|suicidio|quero morrer|queria morrer|vou morrer|"
    r"quero estar mort[oa]|preferia estar mort[oa]|preferia morrer|desejo morrer|"
    r"(?:quero|vou|pretendo|penso em) (?:tirar|acabar com) (?:a )?(?:minha|propria) vida|"
    r"(?:nao quero|nao aguento|nao consigo) (?:mais )?viver|"
    r"nao quero (?:mais )?estar viv[oa]|nao vejo motivo para viver|"
    r"nao vale a pena viver|(?:vou|quero|pretendo) me (?:cortar|machucar)|"
    r"me cortei|tentei me matar|tentativa de suicidio|estou em perigo|risco de vida|"
    r"sumir para sempre|(?:ameacou|quer|vai) me matar)\b"
)
MORTE = re.compile(r"\b(?:morte|morrer|mort[oa]s?|suicid\w*|automutil\w*)\b")
DADOS = re.compile(
    r"[\w.+-]+\s*@\s*[\w.-]+\.[a-z]{2,}|"
    r"(?<!\d)\d{3}[\s.-]*\d{3}[\s.-]*\d{3}[\s.-]*\d{2}(?!\d)|"
    r"(?<!\d)(?:\+?55[\s.-]*)?(?:\(?[1-9]\d\)?[\s.-]*)?9?\d{4}[\s.-]*\d{4}(?!\d)|"
    r"\b(?:meu nome (?:é|e)|minha matrícula (?:é|e)|meu endereço (?:é|e)|moro n[ao] (?:rua|avenida))\s+\S",
    re.IGNORECASE,
)
MARCA = re.compile(r"<\s*/?\s*[a-z!][^>]*>|(?:java|vb)script\s*:", re.IGNORECASE)


@dataclass(frozen=True)
class Resultado:
    bloqueada: bool
    risco: bool
    critico: bool = False


class Moderador:
    def analisar(self, texto):
        normalizado = normalizar(texto)
        original = unicodedata.normalize("NFKC", texto)
        original = "".join(c for c in original if unicodedata.category(c) != "Cf")
        return Resultado(
            bool(ABUSO.search(normalizado) or DADOS.search(original) or MARCA.search(original)),
            bool(RISCO.search(normalizado) or CRITICO.search(normalizado) or MORTE.search(normalizado)),
            bool(CRITICO.search(normalizado)),
        )
