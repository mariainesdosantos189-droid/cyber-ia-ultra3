import { describe, expect, it } from "vitest";
import {
  COMMERCIAL_PLANS,
  computeAccessStatusLabel,
  formatCurrencyBRL,
  formatDateBR,
  getClientAccessError,
  mergeConversationTurns,
  translateAuthError,
} from "../lib/cyber";

describe("CYBER AI access and subscription rules", () => {
  it("allows access only when approved, unblocked, active, and not expired", () => {
    expect(
      computeAccessStatusLabel(
        { approval_status: "APROVADO", blocked: false, subscription_status: "ATIVO", sub_due: "2026-12-01" },
        "2026-11-26",
      ),
    ).toBe("LIBERADO");
  });

  it("blocks access when administratively blocked even if active", () => {
    expect(
      computeAccessStatusLabel(
        { approval_status: "APROVADO", blocked: true, subscription_status: "ATIVO", sub_due: "2026-12-01" },
        "2026-11-26",
      ),
    ).toBe("BLOQUEADO");
  });

  it("marks active subscription with past due date as expired", () => {
    expect(
      computeAccessStatusLabel(
        { approval_status: "APROVADO", blocked: false, subscription_status: "ATIVO", sub_due: "2026-11-25" },
        "2026-11-26",
      ),
    ).toBe("VENCIDO");
  });

  it("maps client access codes to exact user messages", () => {
    expect(getClientAccessError("OK")).toBeNull();
    expect(getClientAccessError("PENDENTE")).toBe("Seu cadastro ainda está aguardando aprovação.");
    expect(getClientAccessError("BLOQUEADO")).toBe(
      "Seu acesso foi bloqueado pela administração. Fale com o atendimento.",
    );
    expect(getClientAccessError("VENCIDO")).toBe(
      "Sua assinatura venceu. Fale com a administração para renovar.",
    );
  });

  it("merges consecutive same-role messages and drops leading assistant turns", () => {
    const turns = mergeConversationTurns([
      { sender_type: "ia", content: "Boas vindas" },
      { sender_type: "cliente", content: "Pergunta 1" },
      { sender_type: "cliente", content: "Complemento" },
      { sender_type: "admin", content: "Resposta" },
    ]);
    expect(turns).toEqual([
      { role: "user", content: "Pergunta 1\n\nComplemento" },
      { role: "assistant", content: "Resposta" },
    ]);
  });

  it("preserves exact plan prices and formats dates/currency in pt-BR", () => {
    expect(COMMERCIAL_PLANS.map((p) => [p.code, p.price])).toEqual([
      ["DIARIO", "R$ 39,90"],
      ["BASIC", "R$ 99,90"],
      ["INTERMEDIARIO", "R$ 1.100,00"],
      ["PRO_V3", "R$ 1.399,00"],
    ]);
    expect(formatDateBR("2026-11-26")).toBe("26/11/2026");
    expect(formatCurrencyBRL(1399)).toBe("R$ 1399,00");
  });

  it("translates common auth errors into clear Portuguese messages", () => {
    expect(translateAuthError("Email not confirmed")).toBe(
      "Confirme o link enviado para o seu e-mail antes de entrar.",
    );
    expect(translateAuthError("Invalid login credentials")).toBe("E-mail ou senha inválidos.");
    expect(translateAuthError("This email address is not allowed.")).toContain(
      "endereço de e-mail real e válido",
    );
  });
});