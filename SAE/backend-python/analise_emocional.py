"""Classificador textual local, demonstrativo; não é avaliação clínica."""
import re
from collections import Counter
from math import sqrt
from moderation import normalizar

HUMORES = {"bem", "neutro", "triste", "ansioso", "sobrecarregado", "urgente", "prefiro"}
ROTULOS = {
    "triste": "Possíveis sinais de tristeza ou desânimo",
    "ansioso": "Possíveis sinais de preocupação ou ansiedade",
    "sobrecarregado": "Possíveis sinais de cansaço ou sobrecarga",
    "bem": "Possíveis sinais de bem-estar",
}
# Pequeno conjunto de exemplos sintéticos, não dados de estudantes.
EXEMPLOS = {
    "triste": ["triste desanimado desanimada choro chorando sozinho sozinha solidao abatido vazio saudade", "estou triste sinto tristeza quero chorar"],
    "ansioso": ["ansioso ansiosa ansiedade preocupado preocupada preocupacao nervoso nervosa medo inseguro tenso", "estou nervosa com a prova sinto medo"],
    "sobrecarregado": ["cansado cansada exausto exausta sobrecarregado sobrecarregada sobrecarga estressado estresse pressao esgotado", "estou cansado demais muitas tarefas"],
    "bem": ["feliz alegre tranquilo tranquila aliviado aliviada animado animada contente calmo calma", "estou feliz me sinto melhor"],
}
IGNORAR = {"a","o","as","os","de","da","do","e","que","com","um","uma","eu","me","estou","sinto","muito","hoje","mais","nao","se","minha","meu"}
NEGACAO = re.compile(r"\b(?:nao|nunca|sem)\s+(?:\w+\s+){0,2}(?:trist\w*|ansio\w*|medo|preocup\w*|cansad\w*|feliz|bem|nervos\w*)\b")
def vetor(texto):
    return Counter(p for p in normalizar(texto).split() if p not in IGNORAR)

MODELO = {classe: vetor(" ".join(exemplos)) for classe, exemplos in EXEMPLOS.items()}

def similaridade(a, b):
    divisor = sqrt(sum(v*v for v in a.values()) * sum(v*v for v in b.values()))
    return sum(v*b.get(k, 0) for k,v in a.items()) / divisor if divisor else 0

def analisar_emocao(texto):
    """Similaridade lexical com protótipos. Abstenção em texto ambíguo."""
    if NEGACAO.search(normalizar(texto)):
        return "indefinido"
    palavras = vetor(texto)
    ranking = sorted(((similaridade(palavras, perfil), classe) for classe, perfil in MODELO.items()), reverse=True)
    nota, classe = ranking[0]
    return classe if nota >= .12 and nota - ranking[1][0] >= .06 else "indefinido"
