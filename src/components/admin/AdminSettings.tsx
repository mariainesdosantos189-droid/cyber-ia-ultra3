import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_AI_SETTINGS, translateAuthError } from "@/lib/cyber";

const AI_FIELDS = [
  ["model_basic", "Modelo Basic e Diário"],
  ["model_advanced", "Modelo Intermediário"],
  ["model_pro", "Modelo Pro V3"],
  ["ai_limit_hour", "Limite de respostas por hora (por cliente)"],
] as const;

export function AdminSettings({ onSignedOut }: { onSignedOut: () => void }) {
  const [newPassword, setNewPassword] = useState("");
  const [passMsg, setPassMsg] = useState("");
  const [aiMode, setAiMode] = useState<string>(DEFAULT_AI_SETTINGS.ai_mode);
  const [fields, setFields] = useState<Record<string, string>>({
    model_basic: DEFAULT_AI_SETTINGS.model_basic,
    model_advanced: DEFAULT_AI_SETTINGS.model_advanced,
    model_pro: DEFAULT_AI_SETTINGS.model_pro,
    ai_limit_hour: DEFAULT_AI_SETTINGS.ai_limit_hour,
  });
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    void supabase
      .from("app_settings")
      .select("key, value")
      .then(({ data }) => {
        const map = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
        if (map["ai_mode"]) setAiMode(map["ai_mode"]);
        setFields((prev) => ({
          model_basic: map["model_basic"] ?? prev["model_basic"] ?? "",
          model_advanced: map["model_advanced"] ?? prev["model_advanced"] ?? "",
          model_pro: map["model_pro"] ?? prev["model_pro"] ?? "",
          ai_limit_hour: map["ai_limit_hour"] ?? prev["ai_limit_hour"] ?? DEFAULT_AI_SETTINGS.ai_limit_hour,
        }));
      });
  }, []);

  const handlePasswordChange = async () => {
    if (newPassword.length < 12) return setPassMsg("Use pelo menos 12 caracteres.");
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setPassMsg(error ? translateAuthError(error.message) : "Senha alterada.");
    if (!error) setNewPassword("");
  };

  const persistAiSettings = async (rows: readonly [string, string][]) => {
    setSaving(true);
    const now = new Date().toISOString();
    for (const [key, value] of rows) {
      const { error } = await supabase
        .from("app_settings")
        .update({ value, updated_at: now })
        .eq("key", key);
      if (error) {
        setSaving(false);
        toast.error(`Erro: ${error.message}`);
        return false;
      }
    }
    setSaving(false);
    return true;
  };

  const handleSaveAi = async () => {
    const rows: [string, string][] = [
      ["ai_mode", aiMode],
      ...AI_FIELDS.map(([k]): [string, string] => [k, (fields[k] ?? "").trim()]),
    ];
    for (const [key, value] of rows) {
      if (!value) {
        toast.error("Preencha todos os campos.");
        return;
      }
      if (key === "ai_limit_hour" && !(Number(value) >= 1)) {
        toast.error("Limite inválido.");
        return;
      }
    }
    if (await persistAiSettings(rows)) {
      setConfirmReset(false);
      toast.success("Configuração salva.");
    }
  };

  const handleResetAi = async () => {
    const rows: [string, string][] = [
      ["ai_mode", DEFAULT_AI_SETTINGS.ai_mode],
      ["model_basic", DEFAULT_AI_SETTINGS.model_basic],
      ["model_advanced", DEFAULT_AI_SETTINGS.model_advanced],
      ["model_pro", DEFAULT_AI_SETTINGS.model_pro],
      ["ai_limit_hour", DEFAULT_AI_SETTINGS.ai_limit_hour],
    ];
    if (await persistAiSettings(rows)) {
      setAiMode(DEFAULT_AI_SETTINGS.ai_mode);
      setFields({
        model_basic: DEFAULT_AI_SETTINGS.model_basic,
        model_advanced: DEFAULT_AI_SETTINGS.model_advanced,
        model_pro: DEFAULT_AI_SETTINGS.model_pro,
        ai_limit_hour: DEFAULT_AI_SETTINGS.ai_limit_hour,
      });
      setConfirmReset(false);
      toast.success("Configurações restauradas para o padrão.");
    }
  };

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-bold tracking-[0.08em]">CONFIGURAÇÕES</h2>

      <div className="cyber-card max-w-lg space-y-3 p-5">
        <input
          type="password"
          placeholder="Nova senha (mínimo 12 caracteres)"
          autoComplete="new-password"
          className="cyber-input"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="cyber-btn cyber-btn-primary" onClick={handlePasswordChange}>
            ALTERAR SENHA
          </button>
          <button
            type="button"
            className="cyber-btn cyber-btn-danger"
            onClick={async () => {
              await supabase.auth.signOut();
              onSignedOut();
            }}
          >
            SAIR
          </button>
        </div>
        {passMsg && <p className="text-sm text-cyber-gold">{passMsg}</p>}
      </div>

      <div className="cyber-card max-w-xl space-y-3 p-5">
        <div className="text-sm font-bold">IA CLAUDE (RESPOSTA AUTOMÁTICA)</div>
        <div className="text-xs text-muted-foreground">
          No modo manual, o fluxo com o DeepHat continua igual. No modo automático, os modelos Claude integrados respondem diretamente sem chave externa.
        </div>
        <div>
          <label htmlFor="cfg-ai-mode" className="mb-1 block text-xs text-muted-foreground">Modo de atendimento</label>
          <select id="cfg-ai-mode" className="cyber-input" value={aiMode} onChange={(e) => setAiMode(e.target.value)}>
            <option value="manual">manual</option>
            <option value="auto">auto</option>
          </select>
        </div>
        {AI_FIELDS.map(([key, label]) => (
          <div key={key}>
            <label htmlFor={`cfg-${key}`} className="mb-1 block text-xs text-muted-foreground">{label}</label>
            <input
              id={`cfg-${key}`}
              className="cyber-input"
              maxLength={80}
              value={fields[key] ?? ""}
              onChange={(e) => setFields((prev) => ({ ...prev, [key]: e.target.value }))}
            />
          </div>
        ))}
        {confirmReset ? (
          <div className="space-y-2 rounded-md border border-cyber-gold p-3">
            <p className="text-xs text-cyber-gold">
              Restaurar modo de atendimento, modelos e limite por hora para o padrão?
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={saving} className="cyber-btn cyber-btn-gold" onClick={handleResetAi}>
                CONFIRMAR RESET
              </button>
              <button type="button" disabled={saving} className="cyber-btn" onClick={() => setConfirmReset(false)}>
                CANCELAR
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={saving} className="cyber-btn cyber-btn-primary" onClick={handleSaveAi}>
              SALVAR
            </button>
            <button type="button" disabled={saving} className="cyber-btn cyber-btn-gold" onClick={() => setConfirmReset(true)}>
              RESTAURAR PADRÃO
            </button>
          </div>
        )}
      </div>
    </div>
  );
}