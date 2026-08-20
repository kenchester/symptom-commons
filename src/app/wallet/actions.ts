"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type SendTokensState = { error: string | null; ok: boolean };

export async function sendTokens(
  recipientCode: string,
  amount: number,
): Promise<SendTokensState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in.", ok: false };

  const code = recipientCode.trim();
  if (!code) return { error: "Enter a wallet code.", ok: false };
  if (!Number.isInteger(amount) || amount <= 0) {
    return { error: "Enter a positive whole number of tokens.", ok: false };
  }

  const { error } = await supabase.rpc("transfer_tokens", {
    p_recipient_wallet_code: code,
    p_amount: amount,
  });
  if (error) return { error: error.message, ok: false };

  revalidatePath("/wallet");
  return { error: null, ok: true };
}
