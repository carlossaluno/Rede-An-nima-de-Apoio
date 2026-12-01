import sqlite3


class BancoDeDados:
    def __init__(self):
        self.conexao = sqlite3.connect(":memory:", check_same_thread=False)
        self.conexao.row_factory = sqlite3.Row
        self.conexao.executescript("""
            PRAGMA foreign_keys = ON;
            PRAGMA secure_delete = ON;
            CREATE TABLE sessoes (id TEXT PRIMARY KEY, inicio REAL NOT NULL);
            CREATE TABLE mensagens (
                id INTEGER PRIMARY KEY,
                sala TEXT NOT NULL REFERENCES sessoes(id) ON DELETE CASCADE,
                autor TEXT NOT NULL,
                texto TEXT NOT NULL,
                horario TEXT NOT NULL
            );
            CREATE INDEX mensagens_sala ON mensagens(sala, id);
            CREATE TABLE contadores (
                grupo TEXT NOT NULL,
                valor TEXT NOT NULL,
                total INTEGER NOT NULL,
                PRIMARY KEY (grupo, valor)
            );
        """)

    def abrir(self, sala, inicio):
        with self.conexao:
            self.conexao.execute("INSERT INTO sessoes VALUES (?, ?)", (sala, inicio))

    def gravar(self, sala, autor, texto, horario):
        with self.conexao:
            cursor = self.conexao.execute(
                "INSERT INTO mensagens (sala, autor, texto, horario) VALUES (?, ?, ?, ?)",
                (sala, autor, texto, horario),
            )
            return cursor.lastrowid

    def historico(self, sala):
        return self.conexao.execute(
            "SELECT id, autor, texto, horario FROM mensagens WHERE sala = ? ORDER BY id",
            (sala,),
        ).fetchall()

    def apagar(self, sala):
        with self.conexao:
            self.conexao.execute("DELETE FROM sessoes WHERE id = ?", (sala,))

    def contar(self, grupo, valor):
        self.contar_varios([(grupo, valor)])

    def contar_varios(self, pares):
        with self.conexao:
            self.conexao.executemany(
                """INSERT INTO contadores VALUES (?, ?, 1)
                   ON CONFLICT (grupo, valor) DO UPDATE SET total = total + 1""",
                pares,
            )
