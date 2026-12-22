/* Será Que?: uma carta por vez, sem repetir até acabar o baralho.
   Sem framework, sem build. Lê cartas.json (gerado por `seraque baralho`) e,
   para o modo Duvido!, numeros.json (`seraque numeros baralho`); outro caminho: ?cartas=caminho/arquivo.json na URL. */
(function () {
  "use strict";

  const CHAVES = {
    vistas: "seraque.vistas.v1",
    filtro: "seraque.filtro.v1",
    atual: "seraque.atual.v1",
    marcas: "seraque.marcas.v1",
  };
  const CATEGORIAS = {
    animais_e_plantas: "Animais e plantas",
    arte_e_cultura: "Arte e cultura",
    ciencia_e_tecnologia: "Ciência e tecnologia",
    comida_e_bebida: "Comida e bebida",
    corpo_e_saude: "Corpo e saúde",
    espaco: "Espaço",
    esporte: "Esporte",
    geografia: "Geografia",
    historia: "História",
    palavras_e_nomes: "Palavras e nomes",
  };
  /* o modo Duvido! tem temas próprios; os de mesmo nome valem nos dois */
  const TEMAS = {
    animais: "Animais", brasil: "Brasil", ciencia: "Ciência", corpo: "Corpo humano", cultura: "Cultura",
    invencoes: "Invenções", paises: "Países",
  };
  const DIFICULDADES = { 1: "Fácil", 2: "Média", 3: "Difícil" };

  const $ = (id) => document.getElementById(id);
  const el = {
    contador: $("contador"), carta: $("carta"), miolo: $("miolo"),
    frente: $("frente"), verso: $("verso"),
    fCategoria: $("f-categoria"), fDificuldade: $("f-dificuldade"), fPergunta: $("f-pergunta"),
    vCategoria: $("v-categoria"), vDificuldade: $("v-dificuldade"), vPalpite: $("v-palpite"),
    vResposta: $("v-resposta"), vExplicacao: $("v-explicacao"),
    vArtigo: $("v-artigo"), vOrigem: $("v-origem"), vTrecho: $("v-trecho"),
    palpites: $("palpites"), maisMenos: $("maismenos"), fChute: $("f-chute"), fModo: $("filtro-modo"), revelar: $("btn-revelar"), proxima: $("btn-proxima"),
    fCat: $("filtro-categoria"), fDif: $("filtro-dificuldade"), rotuloDif: $("rotulo-dificuldade"),
    recomecar: $("btn-recomecar"), imprimir: $("btn-imprimir"), folha: $("folha"),
    marcar: $("marcar"), baixar: $("btn-baixar"),
  };

  let principal = [];    // cartas.json
  let numeros = [];      // numeros.json, já no formato das outras cartas
  let baralho = [];      // o do modo atual
  let vistas = new Set();
  let filtro = { modo: "", categoria: "", dificuldade: "" };
  let chute = null;      // número mostrado no modo "mais ou menos"
  let atual = null;      // carta na tela, ou null no fim do baralho
  let revelada = false;  // o verso está à mostra
  let respondida = false; // a resposta desta carta já foi vista: não aceita mais palpite
  let marcas = {};       // id da carta -> { marca: "ruim" | "erro", data }

  /* localStorage pode estar bloqueado (modo privado): o jogo segue sem guardar. */
  function ler(chave, padrao) {
    try {
      const v = localStorage.getItem(chave);
      return v === null ? padrao : JSON.parse(v);
    } catch (e) { return padrao; }
  }
  function gravar(chave, valor) {
    try { localStorage.setItem(chave, JSON.stringify(valor)); } catch (e) { /* segue sem guardar */ }
  }

  function noFiltro(c) {
    return (filtro.modo !== "mais" || typeof c.valor === "number") &&
           (!filtro.categoria || c.categoria === filtro.categoria) &&
           (filtro.modo === "duvido" || !filtro.dificuldade || String(c.dificuldade) === filtro.dificuldade);
  }
  const cartasDoFiltro = () => baralho.filter(noFiltro);
  const restantes = () => cartasDoFiltro().filter((c) => !vistas.has(c.id));

  function urlSegura(u) {
    return typeof u === "string" && /^https?:\/\//.test(u) ? u : "";
  }
  function ajustarLink(a, url) {
    const ok = urlSegura(url);
    if (ok) a.href = ok; else a.removeAttribute("href");
    a.hidden = !ok;
  }

  function atualizarContador() {
    const no = cartasDoFiltro();
    const vistasNo = no.filter((c) => vistas.has(c.id)).length;
    const total = baralho.length;
    const vistasTotal = baralho.filter((c) => vistas.has(c.id)).length;
    let txt = `Vistas: ${vistasNo} de ${no.length}`;
    if (no.length !== total) txt += ` (${vistasTotal} de ${total} no baralho)`;
    el.contador.textContent = txt;
  }

  function mostrarFace(virada) {
    revelada = virada;
    el.miolo.classList.toggle("virada", virada);
    /* a face escondida sai da árvore de acessibilidade e da ordem de tab */
    el.frente.inert = virada;
    el.verso.inert = !virada;
    el.frente.setAttribute("aria-hidden", String(virada));
    el.verso.setAttribute("aria-hidden", String(!virada));
    if (virada) respondida = true;
    el.revelar.disabled = !atual;
    el.revelar.textContent = virada ? "Ver pergunta" : "Revelar";
    for (const b of document.querySelectorAll(".palpite-btn")) b.disabled = respondida || !atual;
  }

  /* Número errado de propósito, para cima ou para baixo com a mesma chance */
  function sortearChute(c) {
    const v = c.valor;
    const acima = Math.random() < 0.5;
    if (c.unidade === "%" && acima) return Math.round(v + (100 - v) * (0.3 + Math.random() * 0.5));
    const n = v * (acima ? 1.25 + Math.random() * 1.25 : 0.4 + Math.random() * 0.4);
    const casa = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 1));
    const r = Math.round(n / casa) * casa;
    if (acima) return r > v ? r : Math.floor(v) + 1;
    return r < v ? Math.max(1, r) : Math.ceil(v) - 1;
  }
  const comUnidade = (n, c) => n.toLocaleString("pt-BR") + (c.unidade === "%" ? "%" : " " + c.unidade);

  function mostrarChute(c) {
    const ativo = filtro.modo === "mais" && typeof c.valor === "number";
    chute = ativo ? sortearChute(c) : null;
    el.maisMenos.hidden = el.fChute.hidden = !ativo;
    el.fChute.textContent = "";
    if (!ativo) return;
    const forte = document.createElement("strong");
    forte.textContent = comUnidade(chute, c);
    el.fChute.append("É mais ou menos que", forte);
  }

  /* Carta do Duvido! no formato das outras */
  function deNumero(c) {
    /* "Gols de Marta" já diz a unidade; "Altura da torre" precisa do (m) */
    const diz = c.pergunta.toLowerCase().startsWith(c.unidade.toLowerCase());
    return {
      id: c.id, tipo: "duvido", categoria: c.tema,
      pergunta: c.pergunta + (diz ? "" : ` (${c.unidade})`),
      resposta: c.unidade === "ano" ? String(c.resposta) : comUnidade(c.resposta, c),   // ano não leva ponto de milhar
      explicacao: c.curiosidade, artigo_url: c.fontes[0], fonte_url: c.fontes[1],
    };
  }

  const nomeCategoria = (k) => CATEGORIAS[k] || TEMAS[k] || k;
  const rotuloCategoria = (c) => nomeCategoria(c.categoria);
  const rotuloDif = (c) => (DIFICULDADES[c.dificuldade] ? "· " + DIFICULDADES[c.dificuldade] : "");

  function mostrarCarta(c) {
    atual = c;
    el.carta.classList.remove("fim");
    el.carta.dataset.id = c.id;
    el.carta.dataset.tipo = c.tipo;
    el.fCategoria.textContent = el.vCategoria.textContent = rotuloCategoria(c);
    el.fDificuldade.textContent = el.vDificuldade.textContent = rotuloDif(c);
    el.fPergunta.textContent = c.pergunta;
    el.vResposta.textContent = c.resposta;
    el.vExplicacao.textContent = c.explicacao;
    el.vTrecho.textContent = c.trecho_fonte || "";
    el.vTrecho.parentElement.hidden = !c.trecho_fonte;
    const duvido = c.tipo === "duvido";
    el.vArtigo.textContent = duvido ? (c.fonte_url ? "Fonte 1" : "Fonte") : "Ver o artigo na Wikipédia";
    el.vOrigem.textContent = duvido ? "Fonte 2" : "Origem do fato";
    ajustarLink(el.vArtigo, c.artigo_url);
    ajustarLink(el.vOrigem, c.fonte_url);
    el.vPalpite.hidden = true;
    el.vPalpite.className = "palpite";
    el.vPalpite.textContent = "";
    el.palpites.hidden = c.tipo !== "verdadeiro_ou_falso";
    mostrarChute(c);
    for (const b of document.querySelectorAll(".palpite-btn")) b.classList.remove("escolhido");
    el.vTrecho.parentElement.open = false;
    el.proxima.textContent = "Próxima";
    respondida = false;
    mostrarFace(false);
    atualizarMarcas();
    atualizarContador();
  }

  function atualizarMarcas() {
    const m = atual && marcas[atual.id];
    el.marcar.hidden = !atual;
    for (const b of el.marcar.querySelectorAll("button")) {
      b.setAttribute("aria-pressed", String(Boolean(m) && m.marca === b.dataset.marca));
    }
    const n = Object.keys(marcas).length;
    el.baixar.hidden = !n;
    el.baixar.textContent = `Baixar marcações (${n})`;
  }

  function marcar(marca) {
    if (!atual) return;
    const m = marcas[atual.id];
    if (m && m.marca === marca) delete marcas[atual.id];
    else marcas[atual.id] = { marca, data: new Date().toISOString().slice(0, 10) };
    gravar(CHAVES.marcas, marcas);
    atualizarMarcas();
  }

  /* arquivo lido por `seraque baralho --revisoes` */
  function baixarMarcas() {
    const linhas = Object.entries(marcas).map(([id, m]) => JSON.stringify({ id, marca: m.marca, data: m.data }) + "\n");
    const url = URL.createObjectURL(new Blob(linhas, { type: "application/x-ndjson" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "revisoes.jsonl";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function mostrarFim(mensagem) {
    atual = null;
    delete el.carta.dataset.id;
    el.carta.classList.add("fim");
    el.fCategoria.textContent = "Fim do baralho";
    el.fDificuldade.textContent = "";
    el.fPergunta.textContent = mensagem;
    el.palpites.hidden = el.maisMenos.hidden = el.fChute.hidden = true;
    el.proxima.textContent = "Recomeçar";
    mostrarFace(false);
    gravar(CHAVES.atual, null);
    atualizarMarcas();
    atualizarContador();
  }

  function sortear() {
    const pool = restantes();
    if (!pool.length) {
      const n = cartasDoFiltro().length;
      mostrarFim(n
        ? `Você viu as ${n} cartas deste filtro. Toque em Recomeçar para embaralhar de novo.`
        : "Nenhuma carta com esse filtro. Mude os filtros.");
      return;
    }
    const c = pool[Math.floor(Math.random() * pool.length)];
    vistas.add(c.id);
    gravar(CHAVES.vistas, [...vistas]);
    gravar(CHAVES.atual, c.id);
    mostrarCarta(c);
  }

  function recomecar() {
    /* esquece só as cartas do filtro atual */
    for (const c of cartasDoFiltro()) vistas.delete(c.id);
    gravar(CHAVES.vistas, [...vistas]);
    sortear();
  }

  function proxima() {
    if (!atual && !restantes().length && cartasDoFiltro().length) recomecar();
    else sortear();
  }

  /* botão e espaço: vira a carta para um lado ou para o outro */
  function virar() {
    if (atual) mostrarFace(!revelada);
  }

  function revelar(palpite) {
    if (!atual || respondida) return;
    if (palpite && atual.tipo === "verdadeiro_ou_falso") {
      const certo = palpite.toLowerCase() === String(atual.resposta).trim().toLowerCase();
      el.vPalpite.hidden = false;
      el.vPalpite.className = "palpite " + (certo ? "acertou" : "errou");
      el.vPalpite.textContent = certo ? "Você acertou!" : `Você disse “${palpite}”. Dessa vez não.`;
      for (const b of el.palpites.querySelectorAll("button")) {
        b.classList.toggle("escolhido", b.dataset.palpite === palpite);
      }
    }
    mostrarFace(true);
  }

  function revelarLado(lado) {
    if (!atual || respondida || chute === null) return;
    const certo = (atual.valor > chute ? "mais" : "menos") === lado;
    el.vPalpite.hidden = false;
    el.vPalpite.className = "palpite " + (certo ? "acertou" : "errou");
    el.vPalpite.textContent = `${certo ? "Você acertou!" : "Dessa vez não."} É ${atual.valor > chute ? "mais" : "menos"} que ${comUnidade(chute, atual)}.`;
    for (const b of el.maisMenos.querySelectorAll("button")) b.classList.toggle("escolhido", b.dataset.lado === lado);
    mostrarFace(true);
  }

  function gravarFiltro() { gravar(CHAVES.filtro, filtro); }

  /* troca o baralho e as categorias conforme o modo */
  function aplicarModo() {
    const duvido = filtro.modo === "duvido";
    baralho = duvido ? numeros : principal;
    el.rotuloDif.hidden = duvido;
    while (el.fCat.options.length > 1) el.fCat.remove(1);
    const presentes = new Set(baralho.map((c) => c.categoria));
    const ordem = [...presentes].sort((a, b) => nomeCategoria(a).localeCompare(nomeCategoria(b), "pt-BR"));
    for (const k of ordem) {
      const o = document.createElement("option");
      o.value = k;
      o.textContent = nomeCategoria(k);
      el.fCat.appendChild(o);
    }
    if (![...el.fCat.options].some((o) => o.value === filtro.categoria)) filtro.categoria = "";
    el.fCat.value = filtro.categoria;
  }

  function montarFiltros() {
    if (!numeros.length) el.fModo.querySelector('[value="duvido"]').remove();
    if (![...el.fDif.options].some((o) => o.value === filtro.dificuldade)) filtro.dificuldade = "";
    if (![...el.fModo.options].some((o) => o.value === filtro.modo)) filtro.modo = "";
    el.fModo.value = filtro.modo;
    el.fDif.value = filtro.dificuldade;
    aplicarModo();
  }

  /* Folha de impressão: todas as cartas do filtro atual, em grade */
  function montarFolha() {
    el.folha.textContent = "";
    const mk = (tag, cls, txt) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (txt !== undefined) e.textContent = txt;
      return e;
    };
    for (const c of cartasDoFiltro()) {
      const carta = mk("article", "imp-carta");
      const frente = mk("div", "imp-frente");
      frente.append(mk("p", "rotulo", `${rotuloCategoria(c)} ${rotuloDif(c)}`), mk("p", "pergunta", c.pergunta));
      const corte = mk("div", "imp-corte");
      corte.append(mk("span", "", "✂ dobre ou corte aqui"));
      const verso = mk("div", "imp-verso");
      verso.append(mk("p", "resposta", c.resposta), mk("p", "explicacao", c.explicacao),
        mk("p", "imp-fonte", `Fonte: ${urlSegura(c.artigo_url) || urlSegura(c.fonte_url)}`));
      carta.append(frente, corte, verso);
      el.folha.appendChild(carta);
    }
    el.folha.appendChild(mk("p", "imp-rodape",
      "Textos adaptados da Wikipédia, licença CC BY-SA 4.0 (creativecommons.org/licenses/by-sa/4.0/). "
      + (filtro.modo === "duvido" ? "Dados do Banco Mundial, licença CC BY 4.0 (creativecommons.org/licenses/by/4.0/). " : "")
      + "Será Que?"));
  }

  function imprimir() {
    montarFolha();
    window.print();
  }

  function aoTeclar(ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const alvo = ev.target;
    const tag = alvo && alvo.tagName;
    if (tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA" || tag === "SUMMARY") return;
    if (ev.key === "ArrowRight") {
      ev.preventDefault();
      proxima();
    } else if (ev.key === " " || ev.code === "Space") {
      /* espaço em outro botão ou link faz o que ele diz; no resto, vira a carta */
      if (tag === "BUTTON" || tag === "A") {
        if (alvo !== el.revelar) return;
      }
      ev.preventDefault();
      if (!ev.repeat) virar();
    }
  }

  function erroDeCarga(msg) {
    el.contador.textContent = "Sem cartas";
    el.fPergunta.textContent = msg;
    el.revelar.disabled = true;
    el.proxima.disabled = true;
    el.palpites.hidden = true;
  }

  /* Sem numeros.json, a página segue sem o modo Duvido! */
  async function lerNumeros() {
    try {
      const r = await fetch("numeros.json", { cache: "no-cache" });
      return r.ok ? (await r.json()).cartas.map(deNumero) : [];
    } catch (e) { return []; }
  }

  async function iniciar() {
    const carregando = lerNumeros();
    const params = new URLSearchParams(location.search);
    const caminho = params.get("cartas") || document.body.dataset.cartas || "cartas.json";
    let dados;
    try {
      const r = await fetch(caminho, { cache: "no-cache" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      dados = await r.json();
    } catch (e) {
      erroDeCarga(`Não consegui ler ${caminho}. Abra a página por um servidor (comando: seraque servir), não direto do arquivo, e gere as cartas com: seraque baralho.`);
      return;
    }
    principal = (Array.isArray(dados) ? dados : dados.cartas || []).filter((c) => c && c.id && c.pergunta && c.resposta);
    if (!principal.length) { erroDeCarga("O baralho está vazio."); return; }
    numeros = await carregando;

    const ids = new Set([...principal, ...numeros].map((c) => c.id));
    vistas = new Set((ler(CHAVES.vistas, []) || []).filter((id) => ids.has(id)));
    marcas = ler(CHAVES.marcas, {}) || {};
    filtro = Object.assign({ modo: "", categoria: "", dificuldade: "" }, ler(CHAVES.filtro, {}));
    montarFiltros();

    el.fModo.addEventListener("change", () => { filtro.modo = el.fModo.value; aplicarModo(); gravarFiltro(); sortear(); });
    for (const b of el.maisMenos.querySelectorAll("button")) {
      b.addEventListener("click", () => revelarLado(b.dataset.lado));
    }
    el.fCat.addEventListener("change", () => { filtro.categoria = el.fCat.value; gravarFiltro(); sortear(); });
    el.fDif.addEventListener("change", () => { filtro.dificuldade = el.fDif.value; gravarFiltro(); sortear(); });
    el.revelar.addEventListener("click", virar);
    el.proxima.addEventListener("click", proxima);
    for (const b of el.palpites.querySelectorAll("button")) {
      b.addEventListener("click", () => revelar(b.dataset.palpite));
    }
    el.recomecar.addEventListener("click", recomecar);
    el.imprimir.addEventListener("click", imprimir);
    for (const b of el.marcar.querySelectorAll("button")) {
      b.addEventListener("click", () => marcar(b.dataset.marca));
    }
    el.baixar.addEventListener("click", baixarMarcas);
    document.addEventListener("keydown", aoTeclar);
    window.addEventListener("beforeprint", montarFolha);

    /* volta à carta em que estava, se ainda vale para o filtro */
    const idAtual = ler(CHAVES.atual, null);
    const c = baralho.find((x) => x.id === idAtual);
    if (c && noFiltro(c)) { vistas.add(c.id); mostrarCarta(c); } else sortear();
  }

  iniciar();
})();
