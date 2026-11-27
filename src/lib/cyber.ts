export const WHATSAPP_URL = "https://wa.me/message/KMZ634JJPJPFG1";
export const DEEPHAT_URL = "https://app.deephat.ai/";
export const CLIENT_HELLO_MSG =
  "Bem-vindo à CYBER AI! Envie sua pergunta e nossa equipe preparará uma resposta especializada para você.";

export const DEFAULT_AI_SETTINGS = {
  ai_mode: "manual",
  model_basic: "anthropic/claude-haiku-4-5",
  model_advanced: "anthropic/claude-sonnet-5",
  model_pro: "anthropic/claude-opus-5-5",
  ai_limit_hour: "30",
} as const;

export type PlanCode = "DIARIO" | "BASIC" | "INTERMEDIARIO" | "PRO_V3";

export const PLAN_CODES: readonly PlanCode[] = ["DIARIO", "BASIC", "INTERMEDIARIO", "PRO_V3"];

export const CONV_STATUS_LABELS: Record<string, string> = {
  NOVA: "Nova",
  PENDENTE: "Pendente",
  EM_ATENDIMENTO: "Em atendimento",
  RESPONDIDA: "Respondida",
};

export const CLIENT_CONV_STATUS_LABELS: Record<string, string> = {
  NOVA: "Aguardando atendimento",
  PENDENTE: "Aguardando atendimento",
  EM_ATENDIMENTO: "Em atendimento",
  RESPONDIDA: "Respondida",
};

export interface CommercialPlan {
  code: PlanCode;
  title: string;
  displayName: string;
  price: string;
  unit: string;
  unitUpper: string;
  seal?: string;
  sealVariant?: "gold" | "violet";
  isPro?: boolean;
  buttonVariant: "default" | "primary" | "gold";
  buttonLabel: string;
  features: string[];
  whatsappText: string;
}

export const COMMERCIAL_PLANS: CommercialPlan[] = [
  {
    code: "DIARIO",
    title: "☀️ DIÁRIO",
    displayName: "DIÁRIO",
    price: "R$ 9,90",
    unit: "/ dia",
    unitUpper: "DIA",
    buttonVariant: "default",
    buttonLabel: "ASSINAR DIÁRIO",
    features: ["Acesso à Cyber AI por 1 dia", "Liberação após a confirmação do pagamento"],
    whatsappText:
      "Olá! Tenho interesse no plano CYBER AI DIÁRIO de R$ 9,90 por dia, com acesso de 1 dia à Cyber AI. Gostaria de contratar.",
  },
  {
    code: "BASIC",
    title: "🥉 BASIC",
    displayName: "BASIC",
    price: "R$ 29,90",
    unit: "/ mês",
    unitUpper: "MÊS",
    buttonVariant: "default",
    buttonLabel: "ASSINAR BASIC",
    features: [
      "Chat Cyber AI",
      "Modelo Basic",
      "Perguntas sobre cibersegurança",
      "Análise de mensagens suspeitas",
      "Engenharia social ética",
      "Histórico de conversas",
      "Ferramentas educacionais",
      "Suporte padrão",
    ],
    whatsappText:
      "Olá! Tenho interesse no plano CYBER AI BASIC de R$ 29,90 por mês. Gostaria de receber informações sobre a contratação.",
  },
  {
    code: "INTERMEDIARIO",
    title: "🥈 INTERMEDIÁRIO",
    displayName: "INTERMEDIÁRIO",
    price: "R$ 59,90",
    unit: "/ mês",
    unitUpper: "MÊS",
    seal: "MAIS RECURSOS",
    sealVariant: "violet",
    buttonVariant: "primary",
    buttonLabel: "ASSINAR INTERMEDIÁRIO",
    features: [
      "Modelo Cyber AI Advanced",
      "Análises aprofundadas",
      "Laboratório de engenharia social ética",
      "Simulações de phishing autorizadas",
      "Análise de vulnerabilidades",
      "Ferramentas OSINT",
      "Histórico ampliado",
      "Processamento prioritário",
      "Ferramentas avançadas de defesa",
      "Suporte especializado",
    ],
    whatsappText:
      "Olá! Tenho interesse no plano CYBER AI INTERMEDIÁRIO de R$ 59,90 por mês. Gostaria de contratar.",
  },
  {
    code: "PRO_V3",
    title: "👑 PRO V3",
    displayName: "PRO V3",
    price: "R$ 99,90",
    unit: "/ mês",
    unitUpper: "MÊS",
    seal: "PLANO MAIS COMPLETO",
    sealVariant: "gold",
    isPro: true,
    buttonVariant: "gold",
    buttonLabel: "ASSINAR PRO V3",
    features: [
      "Acesso ao modelo CYBER V3 PRO",
      "Inteligência artificial avançada",
      "Análises aprofundadas de segurança",
      "Laboratórios avançados",
      "Simulações autorizadas",
      "Análise avançada de vulnerabilidades",
      "Ferramentas profissionais de defesa digital",
      "Histórico completo",
      "Prioridade máxima de processamento",
      "Suporte prioritário",
      "Recursos exclusivos do V3 PRO",
    ],
    whatsappText:
      "Olá! Tenho interesse no plano CYBER AI PRO V3 de R$ 99,90 por mês. Gostaria de contratar.",
  },
];

export const MODULES_DATA = [
  {
    name: "ENGENHARIA SOCIAL",
    desc: "Técnicas para conscientização, prevenção e simulações autorizadas.",
  },
  {
    name: "PHISHING LAB",
    desc: "Campanhas educativas simuladas, sem captura de credenciais reais.",
  },
  {
    name: "CYBER SECURITY",
    desc: "Análise de ameaças, vulnerabilidades e proteção digital.",
  },
  {
    name: "RED TEAM",
    desc: "Laboratórios controlados para treinamento ofensivo autorizado.",
  },
  {
    name: "OSINT",
    desc: "Pesquisa em fontes abertas, respeitando privacidade e legislação.",
  },
  {
    name: "ANÁLISE DE GOLPES",
    desc: "Mensagens suspeitas, links e tentativas de fraude.",
  },
  {
    name: "DEFESA DIGITAL",
    desc: "Proteção de contas, dispositivos e sistemas.",
  },
] as const;

export function hojeBelem(now: Date = new Date()): string {
  return now.toLocaleDateString("sv-SE", { timeZone: "America/Belem" });
}

export function formatDateBR(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  return isoDate.split("-").reverse().join("/");
}

export function formatDateTimeBR(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR");
}

export function formatCurrencyBRL(amount: number | null | undefined): string {
  if (amount == null) return "—";
  return `R$ ${Number(amount).toFixed(2).replace(".", ",")}`;
}

export interface AccessCheckProfile {
  approval_status: string;
  blocked: boolean;
  subscription_status: string;
  sub_due: string | null;
}

export function computeAccessStatusLabel(p: AccessCheckProfile, today: string = hojeBelem()): string {
  if (p.approval_status !== "APROVADO") return `SEM ACESSO (${p.approval_status})`;
  if (p.blocked) return "BLOQUEADO";
  if (p.subscription_status !== "ATIVO") {
    return `SEM ACESSO (${p.subscription_status.replaceAll("_", " ")})`;
  }
  if (!p.sub_due || p.sub_due < today) return "VENCIDO";
  return "LIBERADO";
}

export function getClientAccessError(accessCode: string | null | undefined): string | null {
  if (accessCode === "OK") return null;
  if (accessCode === "NAO_CLIENTE") return "Esta área é exclusiva para clientes.";
  if (accessCode === "PENDENTE") return "Seu cadastro ainda está aguardando aprovação.";
  if (accessCode === "REJEITADO") return "Seu cadastro não foi aprovado.";
  if (accessCode === "SUSPENSO") return "Sua conta está suspensa.";
  if (accessCode === "BLOQUEADO") {
    return "Seu acesso foi bloqueado pela administração. Fale com o atendimento.";
  }
  if (accessCode === "VENCIDO") {
    return "Sua assinatura venceu. Fale com a administração para renovar.";
  }
  return "Sua assinatura ainda não está ativa.";
}

export function translateAuthError(message: string | null | undefined): string {
  const m = (message ?? "").toLowerCase();
  if (m.includes("email not confirmed")) {
    return "Confirme o link enviado para o seu e-mail antes de entrar.";
  }
  if (m.includes("invalid login credentials")) {
    return "E-mail ou senha inválidos.";
  }
  if (m.includes("already registered") || m.includes("already been registered")) {
    return "Este e-mail já está cadastrado. Use a opção Já tenho conta para entrar.";
  }
  if (m.includes("email address is not allowed") || m.includes("invalid format")) {
    return "Informe um endereço de e-mail real e válido (evite e-mails fictícios ou com erro de digitação).";
  }
  if (m.includes("rate limit") || m.includes("too many requests")) {
    return "Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.";
  }
  if (m.includes("password")) {
    return "A senha precisa ter pelo menos 8 caracteres.";
  }
  return message || "Não foi possível concluir a solicitação. Tente novamente.";
}

export function mergeConversationTurns(
  messages: readonly { sender_type: string; content: string }[],
): { role: "user" | "assistant"; content: string }[] {
  const turns: { role: "user" | "assistant"; content: string }[] = [];
  for (const m of messages) {
    const role: "user" | "assistant" = m.sender_type === "cliente" ? "user" : "assistant";
    const prev = turns.at(-1);
    if (prev && prev.role === role) {
      prev.content += `\n\n${m.content}`;
    } else {
      turns.push({ role, content: m.content });
    }
  }
  while (turns.length > 0 && turns[0]?.role !== "user") {
    turns.shift();
  }
  return turns;
}