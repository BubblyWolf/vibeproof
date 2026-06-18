export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  format: "openai" | "anthropic";
}

export function llmConfigFromEnv(env: NodeJS.ProcessEnv = process.env): LlmConfig | null {
  const baseUrl = env.VIBEPROOF_LLM_BASE_URL?.trim();
  const apiKey = env.VIBEPROOF_LLM_API_KEY?.trim();
  const model = env.VIBEPROOF_LLM_MODEL?.trim();
  const formatRaw = env.VIBEPROOF_LLM_FORMAT?.trim() ?? "openai";

  if (!baseUrl || !apiKey || !model) {
    return null;
  }

  const format = formatRaw === "anthropic" ? "anthropic" : "openai";

  return { baseUrl, apiKey, model, format };
}

export type SummarizeFn = (system: string, user: string) => Promise<string>;

export function makeSummarizer(cfg: LlmConfig): SummarizeFn {
  return async (system: string, user: string): Promise<string> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);

    try {
      let url: string;
      let headers: Record<string, string>;
      let body: unknown;

      if (cfg.format === "anthropic") {
        url = `${cfg.baseUrl}/v1/messages`;
        headers = {
          "x-api-key": cfg.apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        };
        body = {
          model: cfg.model,
          max_tokens: 120,
          system,
          messages: [{ role: "user", content: user }],
        };
      } else {
        url = `${cfg.baseUrl}/v1/chat/completions`;
        headers = {
          Authorization: `Bearer ${cfg.apiKey}`,
          "content-type": "application/json",
        };
        body = {
          model: cfg.model,
          max_tokens: 120,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        };
      }

      const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`LLM request failed: ${response.status} ${response.statusText}`);
      }

      const data = (await response.json()) as Record<string, unknown>;

      let text: string | undefined;

      if (cfg.format === "anthropic") {
        const content = data.content as Array<{ type: string; text?: string }> | undefined;
        text = content?.find((b) => b.type === "text")?.text;
      } else {
        const choices = data.choices as Array<{ message?: { content?: string } }> | undefined;
        text = choices?.[0]?.message?.content;
      }

      const raw = (text ?? "").trim();
      const firstLine = raw.split(/\r?\n/)[0]?.trim() ?? "";

      if (!firstLine) {
        throw new Error("LLM returned empty summary");
      }

      return firstLine;
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        throw new Error("LLM request timed out after 30s");
      }
      if (err instanceof Error) {
        throw new Error(`LLM summarization failed: ${err.message}`);
      }
      throw new Error("LLM summarization failed: unknown error");
    } finally {
      clearTimeout(timeout);
    }
  };
}
