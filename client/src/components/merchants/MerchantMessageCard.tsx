/**
 * Compose a message from NUMU to merchants. The hub shows it as a card at the
 * bottom of every page until the merchant closes it, and keeps it in the bell.
 *
 * With `merchant` it goes to that one merchant. Without, it goes to every live
 * merchant, and the same form keeps the welcome message: the one a new
 * merchant finds in the hub the moment their first store exists.
 */

import { Banner, Button, Card, ConfirmDialog, FormField, Input, Textarea } from "@/ds";
import {
  endWelcomeMessage,
  getWelcomeMessage,
  saveWelcomeMessage,
  sendMerchantMessage,
  type MerchantMessage,
} from "@/services/merchantService";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

const EMPTY: MerchantMessage = { title: "", body: "", whatsapp: "" };
const WELCOME_KEY = ["merchant-welcome-message"];

export function MerchantMessageCard({
  merchant,
}: {
  merchant?: { tenantId: string; storeName: string };
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<MerchantMessage>(EMPTY);
  const [confirming, setConfirming] = useState(false);

  const welcome = useQuery({
    queryKey: WELCOME_KEY,
    queryFn: getWelcomeMessage,
    enabled: !merchant,
  });
  const current = welcome.data?.message ?? null;

  const failed = (err: unknown) => toast.error(err instanceof Error ? err.message : String(err));
  const welcomeDone = (message: string) => (state: { message: MerchantMessage | null }) => {
    toast.success(message);
    queryClient.setQueryData(WELCOME_KEY, state);
  };

  const send = useMutation({
    mutationFn: () => sendMerchantMessage({ ...draft, tenant_id: merchant?.tenantId }),
    onSuccess: ({ sent }) => {
      setConfirming(false);
      if (sent === 0) {
        toast.warning("Nobody received it: no store, or the merchant muted system notifications.");
        return;
      }
      toast.success(`Message sent to ${sent} store${sent === 1 ? "" : "s"}`);
      setDraft(EMPTY);
    },
    onError: failed,
  });
  const saveWelcome = useMutation({
    mutationFn: () => saveWelcomeMessage(draft),
    onSuccess: welcomeDone("Welcome message saved"),
    onError: failed,
  });
  const endWelcome = useMutation({
    mutationFn: endWelcomeMessage,
    onSuccess: welcomeDone("Welcome message turned off"),
    onError: failed,
  });

  const ready = draft.title.trim().length >= 2 && draft.body.trim().length >= 2;
  const busy = send.isPending || saveWelcome.isPending || endWelcome.isPending;
  const set = (patch: Partial<MerchantMessage>) => setDraft({ ...draft, ...patch });

  return (
    <Card
      title={merchant ? `Message ${merchant.storeName}` : "Message merchants"}
      subtitle="Shows in the hub as a card at the bottom of every page"
    >
      <div className="ak-stack">
        {!merchant && current ? (
          <Banner
            tone="info"
            title={`Welcome message is on: ${current.title}`}
            actions={
              <>
                <Button size="sm" variant="outline" onClick={() => setDraft({ ...EMPTY, ...current })}>
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="danger-outline"
                  disabled={busy}
                  onClick={() => endWelcome.mutate()}
                >
                  Turn off
                </Button>
              </>
            }
          >
            Every new merchant gets it on their first store.
          </Banner>
        ) : null}

        <FormField label="Title" required>
          <Input
            dir="auto"
            maxLength={120}
            value={draft.title}
            onChange={(e) => set({ title: e.target.value })}
          />
        </FormField>
        <FormField label="Message" required>
          <Textarea
            dir="auto"
            rows={4}
            maxLength={1000}
            value={draft.body}
            onChange={(e) => set({ body: e.target.value })}
          />
        </FormField>
        <FormField
          label="WhatsApp number"
          hint="Optional. Adds a Chat on WhatsApp button, e.g. 01000000000"
        >
          <Input
            dir="ltr"
            inputMode="tel"
            maxLength={24}
            value={draft.whatsapp ?? ""}
            onChange={(e) => set({ whatsapp: e.target.value })}
          />
        </FormField>

        <div className="ak-cell-line">
          {merchant ? (
            <Button
              size="sm"
              icon="messageCircle"
              loading={send.isPending}
              disabled={!ready || busy}
              onClick={() => send.mutate()}
            >
              Send message
            </Button>
          ) : (
            <>
              <Button
                size="sm"
                icon="megaphone"
                disabled={!ready || busy}
                onClick={() => setConfirming(true)}
              >
                Send to all merchants
              </Button>
              <Button
                size="sm"
                variant="outline"
                loading={saveWelcome.isPending}
                disabled={!ready || busy}
                onClick={() => saveWelcome.mutate()}
              >
                Save as welcome message
              </Button>
            </>
          )}
        </div>
      </div>

      {confirming ? (
        <ConfirmDialog
          open
          tone="warning"
          title="Send to every live merchant?"
          entity={[{ label: "Title", value: draft.title }]}
          consequences={[
            "Every live merchant sees this card in their hub until they close it.",
            "It cannot be edited or taken back once sent.",
          ]}
          confirmLabel={send.isPending ? "Sending…" : "Send to all"}
          onClose={() => setConfirming(false)}
          onConfirm={() => !send.isPending && send.mutate()}
        />
      ) : null}
    </Card>
  );
}
