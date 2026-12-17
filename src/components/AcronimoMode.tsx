import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Search,
  Globe,
  BookOpen,
  Languages,
  Menu,
  Bookmark,
  Star,
  ExternalLink,
  ChevronRight,
  Share2,
  ArrowLeft,
  Info,
  Check,
} from "lucide-react";
import { SearchEntry, LiveTypingData } from "../types";
import { readAcronymSettingsFromCloud } from "../firebase";

interface AcronimoModeProps {
  sessionId?: string;
  onOpenMagician?: () => void;
}

interface WikiArticleData {
  title: string;
  displaytitle: string;
  extract: string;
  description: string;
  thumbnail: string | null;
  originalimage: string | null;
}

// 📚 Rich Portuguese Wikipedia Encyclopedia terms dictionary categorized by 3rd letter (1-based index 3, 0-based index 2)
const ACRONYM_DICTIONARY: { [letter: string]: string[] } = {
  a: [
    "Brasil", "Planeta", "Trabalho", "Amazônia", "Classificação", "Quantidades",
    "Tratado", "Prática", "Gravidade", "Gramática", "Clássico", "Análise",
    "Teatro", "Realidade", "Qualidade", "França", "Praia", "Tradição",
    "Chama", "Drama", "Imagem", "Prata", "Viagem", "Quadro", "Diamante", "Cratera",
  ],
  b: [
    "Urbanização", "Tubarão", "Álbum", "Laboratório", "Robótica", "Tabela",
    "Gabinete", "Cubo", "Sábado", "Debate", "Sabor", "Hábito",
    "Tabaco", "Nobreza", "Lobo", "Submarino", "Público", "Cobertura",
    "Ribossomo", "Sabedoria", "Cabelo", "Nebulosa",
  ],
  c: [
    "Socialismo", "Bactéria", "Sociologia", "Racionalismo", "Decisões", "Recurso",
    "Arcaico", "Vocação", "Picasso", "Escala", "Ficção", "Docente", "Secular",
    "Tecnologia", "Pacífico", "Nacional", "Rochedo", "Seca", "Mecânica",
    "Lucro", "Ciclo", "Vacina", "Faculdade", "Sacrifício", "Núcleo",
  ],
  d: [
    "Indústria", "Modernismo", "Medicina", "Padrão", "Radiação", "Ordem",
    "Vida", "Modelo", "Madeira", "Cidade", "Código", "Cidadão", "Rodovia",
    "Caderno", "Pedra", "Judas", "Médico", "Seda", "Federação", "Poder",
    "Rádio", "Sede", "Rede", "Zodíaco",
  ],
  e: [
    "Meeting", "Ameaça", "Eletricidade", "Energia", "Cientista", "Presidente",
    "Alemanha", "Poema", "Atenas", "Guerra", "Preto", "Crepuscular",
    "Flecha", "Poesia", "Frente", "Eterno", "Crescimento", "Treinamento",
    "Breve", "Areia", "Ideia", "Coelho",
  ],
  f: [
    "Informática", "Influência", "Reflexão", "Referência", "Defesa", "Software",
    "Alfabeto", "Reforma", "Cafeína", "Esfera", "Asfalto", "Infância",
    "Sofá", "Enfermaria", "Safira", "Cofre", "Búfalo", "Sufixo", "Tufão", "Enfeite",
  ],
  g: [
    "Região", "Organização", "Legislação", "Argentina", "Digital", "Ligação",
    "Vigor", "Lógica", "Figura", "Magia", "Regra", "Migração",
    "Gigante", "Segurança", "Vigência", "Significado", "Inglês",
    "Cogumelo", "Fogo", "Jogo", "Lago", "Fuga", "Bagagem", "Magma",
  ],
  h: [
    "Bahia", "Teheran", "Alho", "Olho", "Sahara", "Mahatma",
    "Bahrain", "Cohabitação", "Inhame", "Nehru", "Kahlo", "Lehman",
    "Tahrir", "Rihanna", "Mohawk", "Johanesburgo", "Wahhabismo",
  ],
  i: [
    "Universo", "Princípio", "Edição", "Origem", "Acidente", "Animal",
    "Amizade", "Aliança", "Clima", "Caixa", "Existe", "Emissão", "Crise",
    "União", "Unidade", "Chiado", "Tribo", "Raiz", "Países",
    "Química", "Ética", "Crítica", "Ácido", "Oficina", "Opinião",
  ],
  j: [
    "Objeto", "Sujeito", "Rejeitado", "Laje", "Tijolo", "Major", "Injeção",
    "Adjunto", "Adjetivo", "Anjo", "Cajado", "Mojave", "Pajé",
    "Soja", "Loja", "Beja", "Fujimori", "Tajiquistão", "Kojima", "Rijeka",
  ],
  k: [
    "Viking", "Tokyo", "Baker", "Fokker", "Sake", "Bikini",
    "Hakone", "Fukushima", "Dakar", "Sakura", "Poker",
    "Yukon", "Baku", "Loki", "Nokia", "Takashi", "Mekong", "Sikkim", "Jakarta",
  ],
  l: [
    "Televisão", "Filosofia", "Política", "Religião", "Colégio", "Cilindro",
    "Seleção", "Solução", "Beleza", "Cultura", "Validade", "Polícia",
    "Militar", "Palavra", "Salário", "Galáxia", "Malária", "Silêncio",
    "Cálculo", "Volta", "Folha", "Bolívia", "Holanda", "Polônia",
  ],
  m: [
    "Comunicação", "Comércio", "Hemisfério", "Timbre", "Campo", "Tempo",
    "Simetria", "Almoço", "Câmara", "Demografia", "Símbolo", "Família", "Romance",
    "Famoso", "Número", "Camada", "Semente", "Armada", "Caminho", "Memória",
    "Humor", "Sumário", "Pomar",
  ],
  n: [
    "Conhecimento", "Linguagem", "Cinema", "Genética", "Santidade", "Fantasia",
    "Monumento", "Finanças", "Dinâmica", "Canção", "Vanguarda", "Mineral",
    "Mundo", "Centro", "Sentido", "Ponte", "Banco", "Sonho",
    "Vento", "Canto", "Monte", "Lenda", "Dança", "Renda",
  ],
  o: [
    "Biologia", "Geografia", "Processo", "Produção", "Clone", "Economia",
    "Amor", "Bloco", "Evolução", "Flora", "Flotilha", "Glória", "Troca",
    "Projeto", "Viola", "Aroma", "Choque", "Crosta", "Troia",
    "Profeta", "Slogan", "Cronologia", "Bronze",
  ],
  p: [
    "Espaço", "Espécie", "Experiência", "Império", "Capital", "Esporte",
    "Japão", "Capítulo", "Mapa", "Copo", "Sopa", "Típico", "Rápido",
    "Imprensa", "República", "Tópico", "Lapso", "Dupla", "Cupim",
    "Lupus", "Vapor", "Sopro", "Papel",
  ],
  q: [
    "Arquivo", "Arquitetura", "Pequeno", "Esquema", "Máquina", "Líquido",
    "Esquerda", "Inquérito", "Orquestra", "Taquara", "Requinte", "Esquina",
    "Baqueta", "Saque", "Leque", "Paquistão", "Tequila", "Maquete",
  ],
  r: [
    "Europa", "Período", "Forma", "Carta", "Terra", "Variação",
    "Norte", "Corrente", "Circo", "Geração", "Marte", "Força",
    "Direito", "Faro", "Março", "Barco", "Porto", "Verbo", "Curso",
    "Corpo", "Série", "Férias", "Herói", "Ouro", "Ferro", "Terno",
  ],
  s: [
    "História", "Sistema", "Pesquisa", "Museu", "Visão", "Observação",
    "Resultado", "Costumes", "Moscou", "Passado", "Ensino", "Física",
    "Música", "Pessoal", "Básico", "Desenho", "Justiça", "Mestre",
    "Rosto", "Fósforo", "Bossa", "Pássaro", "Leste", "Oeste",
  ],
  t: [
    "Artigo", "Natureza", "Estudo", "Literatura", "Autor", "Metodologia",
    "Categoria", "Outono", "Fator", "Setor", "Motor", "Fato",
    "Estatística", "Futuro", "Metal", "Voto", "Rota", "Nota", "Mito",
    "Ritmo", "Letra", "Pátria", "Sétimo", "Arte", "Gato", "Rato",
  ],
  u: [
    "Educação", "Equilíbrio", "Atuação", "Saúde", "Reunião", "Fauna",
    "Saudade", "Causa", "Naufrágio", "Pauta", "Roupa", "Agudo", "Baú",
    "Feudalismo", "Neutro", "Pluto", "Chuva", "Fruto", "Grua",
    "Acústica", "Bruxa",
  ],
  v: [
    "Invenção", "Divisão", "Novidade", "Advogado", "Investigação", "Governo",
    "Alvo", "Levantamento", "Revolução", "Árvore", "Ouvinte", "Nuvem",
    "Livro", "Navio", "Neve", "Povo", "Nível", "Jovem",
    "Luva", "Favor", "Cavalo", "Lavoura", "Pavão", "Dívida",
  ],
  w: [
    "Newton", "Hawaii", "Bowie", "Lawrence", "Download",
    "Kuwait", "Sawyer", "Townsend", "Newark", "Lowell",
    "Oswald", "Soweto", "Lewis", "Howard", "Dawkins", "Dawson", "Hawking",
  ],
  x: [
    "Texto", "Fixação", "Maxwell", "Tóxico", "Sexo", "Taxonomia",
    "México", "Luxo", "Lixo", "Boxe", "Hexágono", "Nexos",
    "Toxina", "Rixa", "Píxel", "Sexta", "Saxe", "Saxofone", "Roxa", "Luxúria",
  ],
  y: [
    "Kayak", "Maya", "Goya", "Haydn", "Ceylon", "Taylor", "Neymar",
    "Reyes", "Krypton", "Mayan", "Geyser", "Bayern", "Joyce",
    "Boycott", "Leyden", "Soyuz", "Toyota",
  ],
  z: [
    "Gazeta", "Bazar", "Dezembro", "Reza", "Fuzil", "Razão", "Cozimento",
    "Vazio", "Lazer", "Cozinha", "Mazurca", "Bazuca", "Vozes", "Luzes",
    "Paz", "Fez", "Dizer", "Fazer", "Nazaré", "Bizâncio", "Tez", "Giz", "Sazonal", "Mozart",
  ],
};

// Deterministic shuffle so each article/step distributes different links without flickering on re-render
function pickDeterministicPool(pool: string[], seedStr: string, needed: number): string[] {
  const unique = Array.from(new Set(pool));
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const arr = [...unique];
  for (let i = arr.length - 1; i > 0; i--) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const j = (hash >>> 0) % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  const result: string[] = [];
  for (let i = 0; i < needed; i++) {
    result.push(arr[i % arr.length]);
  }
  return result;
}

// Check if a word has 3rd letter equal to target
function isThirdLetter(word: string, targetLetter: string): boolean {
  if (!word || word.length < 3) return false;
  const cleanWord = word
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return cleanWord[2] === targetLetter.toLowerCase();
}

export const AcronimoMode: React.FC<AcronimoModeProps> = ({
  sessionId = "default",
  onOpenMagician,
}) => {
  const [viewState, setViewState] = useState<"portal" | "article">("portal");
  const [query, setQuery] = useState("");
  const [currentArticleTitle, setCurrentArticleTitle] = useState("Ciência");
  const [language, setLanguage] = useState<"pt" | "en" | "es">("pt");
  const [isLoadingArticle, setIsLoadingArticle] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [articleData, setArticleData] = useState<WikiArticleData | null>(null);

  // Stored Peek Target Word & Acronym config synced from dashboard/server
  const [secretWord, setSecretWord] = useState<string>("cavalo");
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [presetKeyword, setPresetKeyword] = useState<string>("");
  const [maskedCoverText, setMaskedCoverText] = useState<string>("História do Brasil");
  const [systemPeekWord, setSystemPeekWord] = useState<string>("");
  const [showSystemPeek, setShowSystemPeek] = useState<boolean>(false);
  const [wordSource, setWordSource] = useState<"internal" | "inject">("inject");
  const [isSwitchingSource, setIsSwitchingSource] = useState<boolean>(false);

  // Input composer state machine (same behavior as GPT mode + leading-space capture in #acronimo)
  const composerModeRef = useRef<'armed' | 'system_word_real' | 'preset_word_real' | 'space_secret_visible' | 'space_secret_done' | 'secret_masked' | 'real_after_space'>('armed');
  const secretBufferRef = useRef<string>('');
  const spaceSecretWordRef = useRef<string>('');
  const maskedPrefixRef = useRef<string>('');
  const stripNextLeadingSpaceRef = useRef<boolean>(false);
  const systemWordRef = useRef<string>('');
  const localWordLockedRef = useRef<boolean>(false);
  const cloudConfigLoadedRef = useRef<boolean>(false);

  // Secret Triple tap on logo
  const logoTapCountRef = useRef<number>(0);
  const logoTapTimerRef = useRef<any>(null);

  const fetchFreshSystemWord = useCallback(async (): Promise<string> => {
    try {
      const res = await fetch("/api/searches");
      if (res.ok) {
        const data = await res.json();
        if (data.config?.wordSource === "internal" || data.config?.wordSource === "inject") {
          setWordSource(data.config.wordSource);
        }
        if (!cloudConfigLoadedRef.current) {
          if (typeof data.config?.acronymPresetKeyword === "string") {
            setPresetKeyword(data.config.acronymPresetKeyword);
          }
          if (typeof data.config?.acronymMaskedText === "string" && data.config.acronymMaskedText.trim()) {
            setMaskedCoverText(data.config.acronymMaskedText);
          }
        }
        const latestQuery = typeof data.latest?.query === "string" ? data.latest.query.trim() : "";
        const liveQuery =
          typeof data.currentLiveQuery?.[sessionId]?.query === "string"
            ? data.currentLiveQuery[sessionId].query.trim()
            : "";
        const resolved = latestQuery || liveQuery || "";
        systemWordRef.current = resolved;
        setSystemPeekWord(resolved);
        return resolved;
      }
    } catch (e) {
      console.warn("Could not fetch stored search for Acronym mode", e);
    }
    return systemWordRef.current;
  }, [sessionId]);

  // 1. Fetch & Listen to Secret Peek Word & Config from Server (read-only)
  useEffect(() => {
    let eventSource: EventSource | null = null;
    let isCancelled = false;

    const applySystemWord = (incoming: string) => {
      systemWordRef.current = incoming;
      setSystemPeekWord(incoming);
      if (incoming && !localWordLockedRef.current) {
        setSecretWord((prev) => {
          if (prev !== incoming) {
            setCurrentStep(0);
          }
          return incoming;
        });
      }
    };

    void readAcronymSettingsFromCloud()
      .then((cloudCfg) => {
        if (isCancelled || !cloudCfg) return;
        cloudConfigLoadedRef.current = true;
        setPresetKeyword(cloudCfg.presetKeyword);
        setMaskedCoverText(cloudCfg.maskedText);
      })
      .catch(() => {});

    void fetchFreshSystemWord().then((resolved) => {
      if (!isCancelled && resolved) {
        applySystemWord(resolved);
      }
    });

    const connectSSE = () => {
      try {
        eventSource = new EventSource("/api/searches/stream");
        eventSource.addEventListener("snapshot", (e) => {
          try {
            const data = JSON.parse(e.data);
            if (isCancelled) return;
            if (data.config?.wordSource === "internal" || data.config?.wordSource === "inject") {
              setWordSource(data.config.wordSource);
            }
            if (!cloudConfigLoadedRef.current) {
              if (typeof data.config?.acronymPresetKeyword === "string") {
                setPresetKeyword(data.config.acronymPresetKeyword);
              }
              if (typeof data.config?.acronymMaskedText === "string" && data.config.acronymMaskedText.trim()) {
                setMaskedCoverText(data.config.acronymMaskedText);
              }
            }
            const latestQuery = typeof data.latest?.query === "string" ? data.latest.query.trim() : "";
            const liveQuery =
              typeof data.currentLiveQuery?.[sessionId]?.query === "string"
                ? data.currentLiveQuery[sessionId].query.trim()
                : "";
            const incoming = latestQuery || liveQuery || "";
            applySystemWord(incoming);
          } catch {}
        });
        eventSource.addEventListener("configUpdate", (e) => {
          try {
            const cfg = JSON.parse(e.data);
            if (isCancelled || !cfg) return;
            if (cfg.wordSource === "internal" || cfg.wordSource === "inject") {
              setWordSource(cfg.wordSource);
            }
            if (typeof cfg.acronymPresetKeyword === "string") {
              setPresetKeyword(cfg.acronymPresetKeyword);
            }
            if (typeof cfg.acronymMaskedText === "string" && cfg.acronymMaskedText.trim()) {
              setMaskedCoverText(cfg.acronymMaskedText);
            }
          } catch {}
        });
        eventSource.addEventListener("newSearch", (e) => {
          try {
            const newEntry: SearchEntry = JSON.parse(e.data);
            if (isCancelled) return;
            if (
              newEntry.device === "Inject" ||
              !sessionId ||
              sessionId === "all" ||
              newEntry.sessionId === sessionId ||
              sessionId === "default"
            ) {
              applySystemWord(newEntry.query ? newEntry.query.trim() : "");
            }
          } catch {}
        });
        eventSource.addEventListener("liveTyping", (e) => {
          try {
            const data: LiveTypingData = JSON.parse(e.data);
            if (
              !isCancelled &&
              typeof data?.query === "string" &&
              data.query.trim() &&
              (!sessionId || sessionId === "all" || sessionId === "default" || data.sessionId === sessionId)
            ) {
              const liveQ = data.query.trim();
              systemWordRef.current = liveQ;
              setSystemPeekWord(liveQ);
            }
          } catch {}
        });
        eventSource.addEventListener("cleared", () => {
          if (!isCancelled) {
            systemWordRef.current = "";
            setSystemPeekWord("");
          }
        });
        eventSource.onerror = () => {
          eventSource?.close();
          if (!isCancelled) {
            setTimeout(connectSSE, 3000);
          }
        };
      } catch {}
    };

    connectSSE();

    return () => {
      isCancelled = true;
      if (eventSource) eventSource.close();
    };
  }, [sessionId, fetchFreshSystemWord]);

  const handleToggleWordSource = async () => {
    if (isSwitchingSource) return;
    const nextSource: "internal" | "inject" = wordSource === "inject" ? "internal" : "inject";
    setWordSource(nextSource);
    setIsSwitchingSource(true);
    try {
      const res = await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wordSource: nextSource }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.config?.wordSource === "internal" || data.config?.wordSource === "inject") {
          setWordSource(data.config.wordSource);
        }
        if (data.snapshot) {
          const latestQuery =
            typeof data.snapshot.latest?.query === "string"
              ? data.snapshot.latest.query.trim()
              : "";
          const liveQuery =
            typeof data.snapshot.currentLiveQuery?.[sessionId]?.query === "string"
              ? data.snapshot.currentLiveQuery[sessionId].query.trim()
              : "";
          const resolved = latestQuery || liveQuery || "";
          systemWordRef.current = resolved;
          setSystemPeekWord(resolved);
          if (resolved && !localWordLockedRef.current) {
            setSecretWord((prev) => {
              if (prev !== resolved) setCurrentStep(0);
              return resolved;
            });
          }
        }
      }
    } catch (err) {
      console.warn("Error toggling word source in Acronym mode", err);
    } finally {
      setIsSwitchingSource(false);
    }
  };

  const activeSecretWord = secretWord;

  // Extract array of clean characters from active secret word (letters only)
  const secretLetters = activeSecretWord
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z]/g, "")
    .split("");

  const effectiveLetters = secretLetters.length > 0 ? secretLetters : ["c", "a", "v", "a", "l", "o"];
  const targetChar = effectiveLetters[currentStep % effectiveLetters.length] || "c";

  // 2. Fetch and format Wikipedia article
  const loadArticle = async (titleToLoad: string) => {
    setIsLoadingArticle(true);
    setCurrentArticleTitle(titleToLoad);
    setViewState("article");

    try {
      const res = await fetch(
        `/api/wiki-summary?q=${encodeURIComponent(titleToLoad)}&lang=${language}`
      );
      if (res.ok) {
        const data: WikiArticleData = await res.json();
        setArticleData(data);
      } else {
        setArticleData({
          title: titleToLoad,
          displaytitle: titleToLoad,
          extract: `${titleToLoad} é um conceito e tema de fundamental relevância registrado no acervo da enciclopédia livre, com ramificações históricas e teóricas documentadas ao longo das eras.`,
          description: "Artigo da Wikipédia",
          thumbnail: null,
          originalimage: null,
        });
      }
    } catch {
      setArticleData({
        title: titleToLoad,
        displaytitle: titleToLoad,
        extract: `${titleToLoad} é amplamente reconhecido na literatura e nas ciências contemporâneas como um marco de estudo.`,
        description: "Artigo da Wikipédia",
        thumbnail: null,
        originalimage: null,
      });
    } finally {
      setIsLoadingArticle(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const resetSearchComposer = useCallback(() => {
    setQuery("");
    setSuggestions([]);
    composerModeRef.current = "armed";
    secretBufferRef.current = "";
    spaceSecretWordRef.current = "";
    maskedPrefixRef.current = "";
    stripNextLeadingSpaceRef.current = false;
  }, []);

  const getMaskedChars = useCallback(
    (secretLen: number): string => {
      if (secretLen <= 0) return "";
      const cover = maskedCoverText.trim() || "História do Brasil";
      const extended =
        secretLen <= cover.length
          ? cover
          : `${cover} contemporânea e antiga`;
      return extended.slice(0, Math.min(secretLen, extended.length));
    },
    [maskedCoverText]
  );

  const handleSearchInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextVal = e.target.value;
    const prevVal = query;

    // Mode 1: Leading '.' (system word) or ',' (preset word) -> real-time unmasked typing
    if (
      composerModeRef.current === "system_word_real" ||
      composerModeRef.current === "preset_word_real"
    ) {
      if (stripNextLeadingSpaceRef.current) {
        stripNextLeadingSpaceRef.current = false;
        if (nextVal.length > 0 && nextVal.trim().length === 0) {
          setQuery("");
          return;
        }
      }
      if (nextVal.length === 0 && prevVal.length > 0) {
        resetSearchComposer();
        return;
      }
      setQuery(nextVal);
      return;
    }

    // Mode 1b: Leading Space -> type secret word visibly until next Space, then capture & clear bar
    if (composerModeRef.current === "space_secret_visible") {
      if (nextVal.length === 0 && prevVal.length > 0) {
        resetSearchComposer();
        return;
      }
      if (nextVal.trim().length === 0) {
        setQuery("");
        return;
      }
      const spaceIdx = nextVal.indexOf(" ");
      if (spaceIdx !== -1) {
        const captured = nextVal.slice(0, spaceIdx).trim();
        const remainder = nextVal.slice(spaceIdx + 1).replace(/^\s+/, "");
        if (captured.length > 0) {
          spaceSecretWordRef.current = captured;
          localWordLockedRef.current = true;
          setSecretWord(captured);
          setCurrentStep(0);
          composerModeRef.current = "space_secret_done";
          setQuery(remainder);
          return;
        }
      }
      setQuery(nextVal.replace(/^\s+/, ""));
      return;
    }

    // Mode 1c: Secret word already captured after closing Space -> type visible search topic freely
    if (composerModeRef.current === "space_secret_done") {
      setQuery(nextVal);
      return;
    }

    // Mode 2b: Space was pressed after local secret word -> secretBuffer locked, type freely in real time
    if (composerModeRef.current === "real_after_space") {
      if (nextVal.length === 0) {
        resetSearchComposer();
        return;
      }

      if (nextVal.length >= maskedPrefixRef.current.length) {
        setQuery(nextVal);
        return;
      }

      // User backspaced past masked prefix back into the secret word
      const deletedIntoPrefix = maskedPrefixRef.current.length - nextVal.length;
      composerModeRef.current = "secret_masked";
      maskedPrefixRef.current = "";
      const extraDeletes = Math.max(0, deletedIntoPrefix - 1);
      secretBufferRef.current = secretBufferRef.current.slice(
        0,
        Math.max(0, secretBufferRef.current.length - extraDeletes)
      );
      if (secretBufferRef.current.length === 0) {
        composerModeRef.current = "armed";
        setQuery("");
      } else {
        setQuery(getMaskedChars(secretBufferRef.current.length));
      }
      return;
    }

    if (nextVal.length === 0) {
      resetSearchComposer();
      return;
    }

    // Armed state (first character)
    if (composerModeRef.current === "armed" && prevVal.length === 0) {
      if (nextVal.startsWith(".")) {
        composerModeRef.current = "system_word_real";
        const rest = nextVal.slice(1).replace(/^\s+/, "");
        stripNextLeadingSpaceRef.current = nextVal.length === 1;
        setQuery(rest);
        void fetchFreshSystemWord();
        return;
      }

      if (nextVal.startsWith(",")) {
        composerModeRef.current = "preset_word_real";
        const rest = nextVal.slice(1).replace(/^\s+/, "");
        stripNextLeadingSpaceRef.current = nextVal.length === 1;
        setQuery(rest);
        return;
      }

      if (nextVal.startsWith(" ")) {
        composerModeRef.current = "space_secret_visible";
        const afterLeading = nextVal.slice(1).replace(/^\s+/, "");
        const spaceIdx = afterLeading.indexOf(" ");
        if (spaceIdx !== -1) {
          const captured = afterLeading.slice(0, spaceIdx).trim();
          const remainder = afterLeading.slice(spaceIdx + 1).replace(/^\s+/, "");
          if (captured.length > 0) {
            spaceSecretWordRef.current = captured;
            localWordLockedRef.current = true;
            setSecretWord(captured);
            setCurrentStep(0);
            composerModeRef.current = "space_secret_done";
            setQuery(remainder);
            return;
          }
        }
        setQuery(afterLeading);
        return;
      }

      composerModeRef.current = "secret_masked";
    }

    // Backspace during secret_masked phase
    if (nextVal.length < prevVal.length) {
      const delCount = prevVal.length - nextVal.length;
      secretBufferRef.current = secretBufferRef.current.slice(
        0,
        Math.max(0, secretBufferRef.current.length - delCount)
      );
      if (secretBufferRef.current.length === 0) {
        composerModeRef.current = "armed";
        setQuery("");
      } else {
        setQuery(getMaskedChars(secretBufferRef.current.length));
      }
      return;
    }

    // Insertion during secret_masked phase
    let added = "";
    if (nextVal.startsWith(prevVal)) {
      added = nextVal.slice(prevVal.length);
    } else {
      let start = 0;
      while (start < prevVal.length && start < nextVal.length && prevVal[start] === nextVal[start]) {
        start++;
      }
      added = nextVal.slice(start);
    }

    if (!added) return;

    const spaceIdx = added.indexOf(" ");
    if (spaceIdx !== -1) {
      const beforeSpace = added.slice(0, spaceIdx);
      const afterSpace = added.slice(spaceIdx + 1);
      secretBufferRef.current += beforeSpace;
      const prefix = getMaskedChars(secretBufferRef.current.length + 1);
      maskedPrefixRef.current = prefix;
      composerModeRef.current = "real_after_space";
      setQuery(prefix + afterSpace);
    } else {
      secretBufferRef.current += added;
      setQuery(getMaskedChars(secretBufferRef.current.length));
    }
  };

  // Perform a search inside Wikipedia
  const handlePerformSearch = async (overrideTerm?: string) => {
    const cover = maskedCoverText.trim() || "História do Brasil";
    let finalTitle = "";

    if (composerModeRef.current === "space_secret_done") {
      finalTitle = (overrideTerm ?? query).trim();
      const chosen = spaceSecretWordRef.current.trim();
      if (chosen) {
        localWordLockedRef.current = true;
        setSecretWord(chosen);
      }
    } else if (composerModeRef.current === "preset_word_real") {
      finalTitle = (overrideTerm ?? query).trim();
      const chosenPreset =
        presetKeyword.trim() ||
        systemWordRef.current.trim() ||
        (await fetchFreshSystemWord()).trim();
      if (chosenPreset) {
        localWordLockedRef.current = true;
        setSecretWord(chosenPreset);
      }
    } else if (composerModeRef.current === "system_word_real") {
      localWordLockedRef.current = false;
      finalTitle = (overrideTerm ?? query).trim();
      const fresh = systemWordRef.current.trim() || (await fetchFreshSystemWord()).trim();
      if (fresh) {
        setSecretWord(fresh);
      }
    } else if (composerModeRef.current === "real_after_space") {
      const typedAfterPrefix = query.slice(maskedPrefixRef.current.length).trim();
      finalTitle = overrideTerm ? overrideTerm.trim() : typedAfterPrefix.length > 0 ? query.trim() : cover;
      const localSecret = secretBufferRef.current.trim();
      if (localSecret) {
        localWordLockedRef.current = true;
        setSecretWord(localSecret);
      }
    } else if (composerModeRef.current === "secret_masked") {
      finalTitle = overrideTerm ? overrideTerm.trim() : cover;
      const localSecret = secretBufferRef.current.trim();
      if (localSecret) {
        localWordLockedRef.current = true;
        setSecretWord(localSecret);
      }
    } else {
      localWordLockedRef.current = false;
      finalTitle = (overrideTerm ?? query).trim();
    }

    if (!finalTitle) return;
    setCurrentStep(0);
    resetSearchComposer();
    void loadArticle(finalTitle);
  };

  // Advance to next letter upon clicking a hyperlink, or redirect to real Wikipedia on the last letter
  const handleHyperlinkClick = (clickedTerm: string, e: React.MouseEvent) => {
    e.preventDefault();

    // If clicking on the link of the last letter of the secret word (e.g., the 6th letter for "cavalo")
    // Redirect directly to the official real Wikipedia page!
    if (currentStep >= effectiveLetters.length - 1) {
      const langPrefix = language === "en" ? "en" : language === "es" ? "es" : "pt";
      window.location.href = `https://${langPrefix}.wikipedia.org/wiki/${encodeURIComponent(clickedTerm)}`;
      return;
    }

    // Advance step: next article will have 3rd letter equal to next letter of secret word!
    setCurrentStep((prev) => prev + 1);
    loadArticle(clickedTerm);
  };

  // Autocomplete suggestions (suppressed while typing secret word after leading Space)
  useEffect(() => {
    if (query.trim() && composerModeRef.current !== "space_secret_visible") {
      setSuggestions([
        query,
        `${query} (história)`,
        `${query} (origem)`,
        `${query} (conceito)`,
        `${query} na cultura popular`,
      ]);
    } else {
      setSuggestions([]);
    }
  }, [query]);

  // Secret Triple Tap on Logo
  const handleSecretTripleTap = () => {
    logoTapCountRef.current += 1;
    if (logoTapTimerRef.current) clearTimeout(logoTapTimerRef.current);

    if (logoTapCountRef.current >= 3) {
      logoTapCountRef.current = 0;
      if (onOpenMagician) onOpenMagician();
      else window.location.hash = "peek";
    } else {
      logoTapTimerRef.current = setTimeout(() => {
        logoTapCountRef.current = 0;
      }, 700);
    }
  };

  // Clean HTML tags helper
  const cleanHtmlTags = (text: string) => {
    if (!text) return "";
    return text.replace(/<[^>]+>/g, "").trim();
  };

  // Build Rich Authentic Wikipedia Article with Natural Hyperlinks (100% with 3rd letter === targetChar)
  const renderInteractiveContent = () => {
    const rawExtract = cleanHtmlTags(
      articleData?.extract ||
      `${currentArticleTitle} compreende uma vasta área de pesquisa e desenvolvimento cultural, histórico e científico.`
    );

    // Format first paragraph cleanly without duplicate prefixes
    let formattedLead = rawExtract;
    const cleanTitle = cleanHtmlTags(currentArticleTitle);
    if (formattedLead.toLowerCase().startsWith(cleanTitle.toLowerCase())) {
      formattedLead = formattedLead.slice(cleanTitle.length).trim();
      if (formattedLead.startsWith(",") || formattedLead.startsWith(":")) {
        formattedLead = formattedLead.slice(1).trim();
      }
    }

    // Pool of available 3rd-letter matching words (strictly verified)
    const rawPool = ACRONYM_DICTIONARY[targetChar] || [
      "Socialismo", "Bactéria", "Sociologia", "Racionalismo", "Tecnologia", "Economia",
    ];
    const verifiedPool = rawPool.filter((w) => isThirdLetter(w, targetChar));
    const safePool = verifiedPool.length > 0 ? verifiedPool : rawPool;

    // Pick 25 slots deterministically across the article so it looks richly linked like real Wikipedia
    const w = pickDeterministicPool(
      safePool,
      `${targetChar}-${currentStep}-${cleanTitle}`,
      25
    );
    const uniqueSeeAlso = Array.from(new Set(w.slice(15, 23)));
    const uniqueCategories = Array.from(new Set(w.slice(21, 25)));

    const renderLink = (term: string, key?: string | number) => (
      <a
        key={key}
        href="#"
        onClick={(e) => handleHyperlinkClick(term, e)}
        className="text-[#3366cc] hover:underline cursor-pointer"
        title={term}
      >
        {term}
      </a>
    );

    return (
      <div className="space-y-4 text-slate-800 text-[15px] sm:text-base leading-relaxed font-serif">
        {/* Paragraph 1: Real Wikipedia extract + natural cross-reference links */}
        <p className="leading-relaxed">
          <strong className="font-bold text-slate-900">{cleanTitle}</strong>
          {formattedLead ? ` ${formattedLead}` : " é amplamente documentado no acervo enciclopédico."} Em estudos comparativos, sua compreensão frequentemente envolve conceitos de{" "}
          {renderLink(w[0])}, {renderLink(w[1])} e {renderLink(w[2])}, além de conexões diretas com {renderLink(w[3])}.[1]
        </p>

        {/* Authentic Wikipedia Table of Contents (Índice) */}
        <div className="inline-block bg-[#f8f9fa] border border-[#a2a9b1] px-4 py-3 rounded-xs text-xs font-sans my-2 min-w-[210px]">
          <p className="font-bold text-center text-slate-900 mb-1.5">Índice</p>
          <ol className="space-y-1 text-[#3366cc]">
            <li>1 <span className="text-slate-700">Contexto e definição</span></li>
            <li>2 <span className="text-slate-700">História e influências</span></li>
            <li>3 <span className="text-slate-700">Aplicações e impacto</span></li>
            <li>4 <span className="text-slate-700">Ver também</span></li>
            <li>5 <span className="text-slate-700">Referências</span></li>
          </ol>
        </div>

        {/* Section 1: Contexto e definição */}
        <div className="border-b border-slate-300 pt-2 pb-1">
          <h2 className="text-xl sm:text-2xl font-serif text-slate-900 font-normal">
            Contexto e definição
          </h2>
        </div>

        <p className="leading-relaxed">
          Ao longo do desenvolvimento moderno, as correlações teóricas integraram estudos fundamentais sobre{" "}
          {renderLink(w[4])} e suas diversas aplicações metodológicas ligadas à {renderLink(w[5])}.[2] A estruturação formal também estabeleceu diálogos profundos com{" "}
          {renderLink(w[6])} e {renderLink(w[7])}, consolidando parâmetros que influenciaram publicações acadêmicas e manuais de referência em escala internacional.[3]
        </p>

        {/* Section 2: História e influências */}
        <div className="border-b border-slate-300 pt-3 pb-1">
          <h2 className="text-xl sm:text-2xl font-serif text-slate-900 font-normal">
            História e influências
          </h2>
        </div>

        <p className="leading-relaxed">
          Documentos preservados indicam que os primeiros debates foram amplamente registrados por pesquisadores dedicados à{" "}
          {renderLink(w[8])} e ao estudo de {renderLink(w[9])}. Essas investigações permitiram formular hipóteses associadas ao{" "}
          {renderLink(w[10])}, destacando princípios indispensáveis para diferenciar abordagens clássicas de correntes centradas em{" "}
          {renderLink(w[11])}.[4]
        </p>

        <p className="leading-relaxed">
          Durante o século XX, a consolidação de núcleos voltados para {renderLink(w[12])} ampliou o intercâmbio entre diferentes tradições de pesquisa, aproximando temas de{" "}
          {renderLink(w[13])} das discussões sobre {renderLink(w[14])}.[5]
        </p>

        {/* Section 3: Aplicações e impacto */}
        <div className="border-b border-slate-300 pt-3 pb-1">
          <h2 className="text-xl sm:text-2xl font-serif text-slate-900 font-normal">
            Aplicações e impacto
          </h2>
        </div>

        <p className="leading-relaxed">
          Na contemporaneidade, novas abordagens continuam a explorar conexões essenciais com{" "}
          {renderLink(w[15])} e análises centradas em {renderLink(w[16])}. Projetos interdisciplinares costumam articular fundamentos de{" "}
          {renderLink(w[17])} com ferramentas ligadas à {renderLink(w[18])}, mantendo o tema relevante em currículos e publicações especializadas.[6]
        </p>

        {/* Section 4: Ver também */}
        <div className="border-b border-slate-300 pt-4 pb-1">
          <h2 className="text-lg sm:text-xl font-serif text-slate-900 font-normal">
            Ver também
          </h2>
        </div>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 list-disc list-inside text-[#3366cc]">
          {uniqueSeeAlso.map((item, idx) => (
            <li key={idx}>
              <a
                href="#"
                onClick={(e) => handleHyperlinkClick(item, e)}
                className="hover:underline cursor-pointer font-sans text-sm"
              >
                {item}
              </a>
            </li>
          ))}
        </ul>

        {/* Section 5: Referências */}
        <div className="border-b border-slate-300 pt-4 pb-1">
          <h2 className="text-lg sm:text-xl font-serif text-slate-900 font-normal">
            Referências
          </h2>
        </div>
        <ol className="list-decimal list-inside space-y-1 text-xs text-slate-500 font-sans">
          <li>Enciclopédia Universal, Volume IV, p. 112-118 (2019).</li>
          <li>Revista Brasileira de Estudos Contemporâneos, Edição 45 (2021).</li>
          <li>Arquivos de Filosofia e Ciência Aplicada, Artigo 19 (2020).</li>
          <li>Anais do Simpósio Internacional de Pesquisa Documental (2022).</li>
          <li>Dicionário Histórico e Temático Internacional (2023).</li>
          <li>Cadernos de Metodologia e Síntese Enciclopédica (2024).</li>
        </ol>

        {/* Wikipedia Categories Bar */}
        <div className="bg-[#f8f9fa] border border-[#a2a9b1] px-3 py-2 rounded-xs text-xs font-sans flex flex-wrap items-center gap-x-2 gap-y-1 mt-4">
          <span className="font-semibold text-[#54595d]">Categorias:</span>
          {uniqueCategories.map((cat, idx) => (
            <React.Fragment key={cat}>
              {idx > 0 && <span className="text-[#a2a9b1]">|</span>}
              {renderLink(cat)}
            </React.Fragment>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#f8f9fa] text-[#202122] flex flex-col font-sans">
      {/* Authentic Wikipedia Navigation Header */}
      <header className="bg-white border-b border-[#a2a9b1] sticky top-0 z-30 shadow-xs">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2 flex items-center justify-between gap-3">
          {/* Logo & Portal Branding */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              onClick={() => setViewState("portal")}
              className="text-[#54595d] hover:text-black p-1 rounded-sm"
              title="Menu Principal"
            >
              <Menu size={20} />
            </button>
            <div
              onClick={handleSecretTripleTap}
              className="flex items-center gap-2 cursor-pointer select-none"
              title="Wikipédia, a enciclopédia livre"
            >
              <div className="w-8 h-8 rounded-full bg-[#f8f9fa] border border-[#a2a9b1] flex items-center justify-center text-slate-800 shadow-2xs font-serif font-black text-lg">
                W
              </div>
              <div className="hidden sm:flex flex-col leading-none">
                <span className="font-serif font-bold text-base tracking-tight text-black">
                  WIKIPÉDIA
                </span>
                <span className="text-[10px] text-[#54595d] uppercase tracking-wider">
                  A enciclopédia livre
                </span>
              </div>
            </div>
          </div>

          {/* Real Search Bar */}
          <div className="flex-1 max-w-xl relative">
            <div className="flex items-center bg-[#f8f9fa] border border-[#a2a9b1] rounded-sm focus-within:border-[#3366cc] focus-within:bg-white focus-within:ring-1 focus-within:ring-[#3366cc] transition-all">
              <div className="pl-3 text-[#72777d]">
                <Search size={16} />
              </div>
              <input
                type="text"
                value={query}
                onChange={handleSearchInputChange}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handlePerformSearch();
                  }
                }}
                placeholder="Pesquisar na Wikipédia..."
                className="w-full py-1.5 px-2 bg-transparent outline-none text-sm text-[#202122] placeholder:text-[#72777d]"
              />
              {query && (
                <button
                  onClick={() => void handlePerformSearch()}
                  className="px-3 py-1 bg-[#3366cc] text-white text-xs font-semibold rounded-xs mr-1 hover:bg-[#2a4b8d] transition"
                >
                  Pesquisar
                </button>
              )}
            </div>

            {/* Suggestions Dropdown */}
            {suggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-[#a2a9b1] shadow-lg rounded-sm overflow-hidden z-50 animate-fade-in">
                {suggestions.map((item, idx) => (
                  <div
                    key={idx}
                    onClick={() => handlePerformSearch(item)}
                    className="px-3 py-2 text-sm text-[#202122] hover:bg-[#eaecf0] cursor-pointer flex items-center gap-2 border-b border-[#eaecf0] last:border-0"
                  >
                    <Search size={14} className="text-[#72777d]" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Language & Actions */}
          <div className="flex items-center gap-2 text-xs text-[#54595d]">
            <button
              onClick={() => setLanguage((l) => (l === "pt" ? "en" : l === "en" ? "es" : "pt"))}
              className="flex items-center gap-1 hover:text-black py-1 px-2 rounded-sm border border-transparent hover:border-[#a2a9b1]"
            >
              <Languages size={15} />
              <span className="uppercase font-semibold">{language}</span>
            </button>
          </div>
        </div>
      </header>

      {/* ============================================================ */}
      {/* 1. PORTAL LANDING VIEW                                       */}
      {/* ============================================================ */}
      {viewState === "portal" && (
        <main className="flex-1 max-w-4xl mx-auto w-full p-4 sm:p-8">
          <div className="text-center my-6 sm:my-10">
            <div className="inline-block p-4 rounded-full bg-white border border-[#a2a9b1] mb-4 shadow-sm">
              <Globe size={48} className="text-[#202122]" />
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl text-black font-normal mb-2">
              Wikipédia
            </h1>
            <p className="text-sm sm:text-base text-[#54595d] font-serif italic">
              A enciclopédia livre disponível em mais de 300 idiomas
            </p>
          </div>

          {/* Quick Start Articles */}
          <div className="bg-white border border-[#a2a9b1] p-5 rounded-xs shadow-xs">
            <h3 className="text-sm font-bold uppercase text-[#54595d] tracking-wider mb-4 border-b border-[#eaecf0] pb-2">
              Artigos em Destaque
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { title: "Ciência", desc: "Corpo de conhecimento empírico e teórico sobre o universo." },
                { title: "História", desc: "Estudo dos eventos e sociedades humanas ao longo do tempo." },
                { title: "Filosofia", desc: "Investigação sobre a existência, conhecimento e valores." },
                { title: "Planeta Terra", desc: "O terceiro planeta do Sistema Solar habitado por seres vivos." },
              ].map((art, idx) => (
                <div
                  key={idx}
                  onClick={() => loadArticle(art.title)}
                  className="p-3 border border-[#eaecf0] hover:border-[#3366cc] rounded-xs cursor-pointer hover:bg-[#f8f9fa] transition group"
                >
                  <span className="font-bold text-[#3366cc] group-hover:underline text-base block font-serif">
                    {art.title}
                  </span>
                  <span className="text-xs text-[#54595d] line-clamp-2 mt-0.5">
                    {art.desc}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </main>
      )}

      {/* ============================================================ */}
      {/* 2. ARTICLE READING VIEW                                      */}
      {/* ============================================================ */}
      {viewState === "article" && (
        <main className="flex-1 max-w-4xl mx-auto w-full bg-white border-x border-[#a2a9b1] p-4 sm:p-8 shadow-xs">
          {/* Article Header & Tools */}
          <div className="border-b border-[#a2a9b1] pb-2 mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h1 className="text-2xl sm:text-3xl font-serif text-black font-normal">
                {cleanHtmlTags(articleData?.displaytitle || articleData?.title || currentArticleTitle)}
              </h1>
              <p className="text-xs text-[#54595d] mt-0.5">
                Origem: Wikipédia, a enciclopédia livre.
              </p>
            </div>

            <div className="flex items-center gap-3 text-xs text-[#54595d]">
              <span className="text-[#3366cc] cursor-pointer hover:underline">
                Artigo
              </span>
              <span className="text-[#3366cc] cursor-pointer hover:underline">
                Discussão
              </span>
              <span className="text-[#3366cc] cursor-pointer hover:underline hidden sm:inline">
                Editar
              </span>
              <span className="text-[#3366cc] cursor-pointer hover:underline hidden sm:inline">
                Histórico
              </span>
            </div>
          </div>

          {/* Loading Indicator */}
          {isLoadingArticle && (
            <div className="py-12 text-center text-[#54595d]">
              <div className="inline-block w-6 h-6 border-2 border-[#3366cc] border-t-transparent rounded-full animate-spin mb-2" />
              <p className="text-xs">Carregando artigo enciclopédico...</p>
            </div>
          )}

          {/* Article Content with Hyperlinks */}
          {!isLoadingArticle && renderInteractiveContent()}
        </main>
      )}

      {/* Discreet Peek Banner (toggled by "Desenvolvedores" in footer) */}
      {showSystemPeek && (
        <div
          onClick={() => setShowSystemPeek(false)}
          className="bg-slate-900/95 text-white px-4 py-2.5 flex items-center justify-between gap-3 shadow-md border-t border-slate-800 cursor-pointer animate-fade-in"
        >
          <div className="flex items-center gap-2 overflow-hidden">
            <span className="text-xs text-slate-400 shrink-0">Palavra (.):</span>
            {systemPeekWord ? (
              <span className="text-sm sm:text-base font-bold text-white tracking-wide truncate">
                "{systemPeekWord}"
              </span>
            ) : (
              <span className="text-xs text-slate-400 italic truncate">
                {wordSource === "inject"
                  ? "Aguardando palavra do Inject..."
                  : "Aguardando espectador digitar no Google/Wikipédia..."}
              </span>
            )}
          </div>
          <span className="text-[10px] text-slate-400 bg-slate-800 px-2 py-0.5 rounded border border-slate-700 shrink-0">
            Toque para ocultar
          </span>
        </div>
      )}

      {/* Authentic Wikipedia Footer */}
      <footer className="bg-[#eaecf0] border-t border-[#a2a9b1] py-6 px-4 text-center text-xs text-[#54595d] mt-auto">
        <div className="max-w-4xl mx-auto space-y-2">
          <p>
            O texto está disponível sob a Licença Creative Commons Atribuição-CompartilhaIgual 4.0;
            termos adicionais podem ser aplicados.
          </p>
          <div className="flex flex-wrap justify-center gap-4 text-[#3366cc]">
            <a href="#" onClick={(e) => e.preventDefault()} className="hover:underline">Política de privacidade</a>
            <a href="#" onClick={(e) => e.preventDefault()} className="hover:underline">Sobre a Wikipédia</a>
            <a href="#" onClick={(e) => e.preventDefault()} className="hover:underline">Avisos gerais</a>
            <button
              type="button"
              onClick={() => void handleToggleWordSource()}
              disabled={isSwitchingSource}
              className="hover:underline cursor-pointer disabled:opacity-60"
              title={
                wordSource === "inject"
                  ? "Modo atual: Inject (toque para mudar para Interna)"
                  : "Modo atual: Interna (toque para capturar Inject)"
              }
            >
              {isSwitchingSource ? "..." : wordSource === "inject" ? "Inject" : "Interna"}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowSystemPeek((prev) => !prev);
                void fetchFreshSystemWord();
              }}
              className="hover:underline cursor-pointer"
            >
              Desenvolvedores
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
