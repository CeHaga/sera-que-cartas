/* Duvido!: cada jogador fala um número maior ou duvida do anterior.
   Lê numeros.json (gerado por `seraque numeros baralho`). */
(function () {
  "use strict";

  const TEMAS = {
    animais: "Animais", brasil: "Brasil", ciencia: "Ciência", corpo: "Corpo humano", cultura: "Cultura",
    espaco: "Espaço", esporte: "Esporte", geografia: "Geografia", historia: "História",
    invencoes: "Invenções", paises: "Países",
  };
  const CHAVE = "seraque.duvido.v1";
  const CHAVE_MARCAS = "seraque.marcas.v1";   // a mesma da página principal, que baixa revisoes.jsonl
  const MAX = 10;
  const $ = (id) => document.getElementById(id);

  let baralho = [];
  let estado = { jogadores: [{ nome: "", perdidas: 0 }, { nome: "", perdidas: 0 }], temas: null, vistas: [], vez: 0 };
  let carta = null;
  let ultimo = null;      // { valor, quem }

  function ler(chave, padrao) {
    try { return JSON.parse(localStorage.getItem(chave)) || padrao; } catch (e) { return padrao; }
  }
  function gravar(chave, v) {
    try { localStorage.setItem(chave, JSON.stringify(v)); } catch (e) { /* segue sem guardar */ }
  }
  const salvar = () => gravar(CHAVE, estado);
  const nome = (i) => estado.jogadores[i].nome || `Jogador ${i + 1}`;
  const doTema = () => baralho.filter((c) => estado.temas.includes(c.tema));
  /* ano não leva ponto de milhar */
  const formatar = (n, c) => (c.unidade === "ano" ? String(n) : n.toLocaleString("pt-BR"));
  /* "Gols de Marta" já diz a unidade; "Altura da torre" precisa do (m) */
  const unidade = (c) => (c.pergunta.toLowerCase().startsWith(c.unidade.toLowerCase()) ? "" : ` (${c.unidade})`);

  function contador() {
    const t = doTema();
    $("contador").textContent = `Vistas: ${t.filter((c) => estado.vistas.includes(c.id)).length} de ${t.length}`;
  }

  /* ---------- começo ---------- */
  function montarNomes() {
    $("nomes").textContent = "";
    estado.jogadores.forEach((j, i) => {
      const linha = document.createElement("div");
      linha.className = "jogador";
      const inp = document.createElement("input");
      inp.type = "text";
      inp.maxLength = 20;
      inp.value = j.nome;
      inp.placeholder = `Jogador ${i + 1}`;
      inp.setAttribute("aria-label", `Nome do jogador ${i + 1}`);
      inp.addEventListener("input", () => { j.nome = inp.value.trim(); });
      linha.append(inp);
      if (estado.jogadores.length > 2) {
        const x = document.createElement("button");
        x.type = "button";
        x.className = "marca";
        x.textContent = "Tirar";
        x.setAttribute("aria-label", `Tirar ${nome(i)}`);
        x.addEventListener("click", () => { estado.jogadores.splice(i, 1); montarNomes(); });
        linha.append(x);
      }
      $("nomes").append(linha);
    });
    $("btn-mais-jogador").hidden = estado.jogadores.length >= MAX;
  }

  function montarTemas() {
    $("temas").textContent = "";
    for (const t of Object.keys(TEMAS)) {
      const n = baralho.filter((c) => c.tema === t).length;
      if (!n) continue;
      const l = document.createElement("label");
      const c = document.createElement("input");
      c.type = "checkbox";
      c.value = t;
      c.checked = estado.temas.includes(t);
      c.addEventListener("change", () => {
        estado.temas = [...$("temas").querySelectorAll("input:checked")].map((x) => x.value);
        contador();
      });
      l.append(c, `${TEMAS[t]} (${n})`);
      $("temas").append(l);
    }
  }

  function mostrarInicio() {
    $("jogo").hidden = true;
    $("inicio").hidden = false;
    $("aviso").textContent = "";
    montarNomes();
    montarTemas();
    contador();
  }

  function comecar(ev) {
    ev.preventDefault();
    if (!estado.temas.length) { $("aviso").textContent = "Escolha pelo menos um tema."; return; }
    estado.vez %= estado.jogadores.length;
    $("inicio").hidden = true;
    $("jogo").hidden = false;
    novaCarta();
  }

  /* ---------- rodada ---------- */
  function novaCarta() {
    let pool = doTema().filter((c) => !estado.vistas.includes(c.id));
    if (!pool.length) {      // acabou: embaralha de novo só os temas escolhidos
      const ids = new Set(doTema().map((c) => c.id));
      estado.vistas = estado.vistas.filter((id) => !ids.has(id));
      pool = doTema();
    }
    carta = pool[Math.floor(Math.random() * pool.length)];
    estado.vistas.push(carta.id);
    ultimo = null;
    salvar();
    $("carta").dataset.id = carta.id;
    $("tema").textContent = TEMAS[carta.tema] || carta.tema;
    $("pergunta").textContent = carta.pergunta + unidade(carta);
    $("verso").hidden = true;
    $("depois").hidden = true;
    $("rodada").hidden = false;
    contador();
    placar();
    turno();
    $("pergunta").focus();
  }

  function turno() {
    $("ultimo").textContent = ultimo
      ? `Último número: ${formatar(ultimo.valor, carta)}, de ${nome(ultimo.quem)}`
      : "Ninguém falou ainda.";
    $("vez").textContent = `Vez de ${nome(estado.vez)}`;
    $("valor").value = "";
    $("erro").textContent = "";
    $("btn-duvido").disabled = !ultimo;
  }

  function falar(ev) {
    ev.preventDefault();
    const txt = $("valor").value.replace(/[.\s]/g, "");
    const n = Number(txt);
    if (!/^\d+$/.test(txt) || !Number.isSafeInteger(n) || n < 1) {
      $("erro").textContent = "Digite um número inteiro.";
      return;
    }
    if (ultimo && n <= ultimo.valor) {
      $("erro").textContent = `Tem que ser maior que ${formatar(ultimo.valor, carta)}.`;
      return;
    }
    ultimo = { valor: n, quem: estado.vez };
    estado.vez = (estado.vez + 1) % estado.jogadores.length;
    turno();
    $("valor").focus();
  }

  function duvidar() {
    if (!ultimo) return;
    const passou = ultimo.valor > carta.resposta;
    const perdedor = passou ? ultimo.quem : estado.vez;
    estado.jogadores[perdedor].perdidas += 1;
    $("perdeu").textContent = passou
      ? `${formatar(ultimo.valor, carta)} passou da resposta. ${nome(perdedor)} perde a rodada.`
      : `${formatar(ultimo.valor, carta)} não passou da resposta. ${nome(perdedor)} duvidou à toa e perde a rodada.`;
    $("resposta").textContent = formatar(carta.resposta, carta);
    $("curiosidade").textContent = carta.curiosidade;
    $("fontes").textContent = "";
    carta.fontes.forEach((u, i) => {
      const a = document.createElement("a");
      a.href = u;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = carta.fontes.length > 1 ? `Fonte ${i + 1}` : "Fonte";
      $("fontes").append(a);
    });
    estado.vez = perdedor;   // quem perdeu começa a próxima
    salvar();
    $("verso").hidden = false;
    $("rodada").hidden = true;
    $("depois").hidden = false;
    marcado();
    placar();
    $("btn-proxima").focus();
  }

  function placar() {
    $("placar").textContent = "";
    estado.jogadores.forEach((j, i) => {
      const li = document.createElement("li");
      const b = document.createElement("strong");
      b.textContent = j.perdidas;
      li.append(nome(i), b);
      $("placar").append(li);
    });
  }

  function marcado() {
    $("btn-erro").setAttribute("aria-pressed", String(Boolean(ler(CHAVE_MARCAS, {})[carta.id])));
  }
  function marcar() {
    const m = ler(CHAVE_MARCAS, {});
    if (m[carta.id]) delete m[carta.id];
    else m[carta.id] = { marca: "erro", data: new Date().toISOString().slice(0, 10) };
    gravar(CHAVE_MARCAS, m);
    marcado();
  }

  async function iniciar() {
    try {
      const r = await fetch("numeros.json", { cache: "no-cache" });
      if (!r.ok) throw new Error(r.status);
      baralho = (await r.json()).cartas;
    } catch (e) {
      $("contador").textContent = "Não consegui carregar as cartas. Recarregue a página.";
      return;
    }
    const existentes = Object.keys(TEMAS).filter((t) => baralho.some((c) => c.tema === t));
    const salvo = ler(CHAVE, {});
    if (Array.isArray(salvo.jogadores) && salvo.jogadores.length >= 2) estado = Object.assign(estado, salvo);
    estado.temas = (estado.temas || existentes).filter((t) => existentes.includes(t));
    $("inicio").addEventListener("submit", comecar);
    $("btn-mais-jogador").addEventListener("click", () => { estado.jogadores.push({ nome: "", perdidas: 0 }); montarNomes(); });
    $("rodada").addEventListener("submit", falar);
    $("btn-duvido").addEventListener("click", duvidar);
    $("btn-pular").addEventListener("click", novaCarta);
    $("btn-proxima").addEventListener("click", novaCarta);
    $("btn-erro").addEventListener("click", marcar);
    $("btn-config").addEventListener("click", () => {
      for (const j of estado.jogadores) j.perdidas = 0;   // jogo novo, placar zerado
      mostrarInicio();
    });
    mostrarInicio();
  }
  iniciar();
})();
