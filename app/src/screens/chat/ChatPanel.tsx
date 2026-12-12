import { getQuickPhrase, phraseText, QUICK_PHRASES } from '@bokstavsjakt/content';
import { MAX_CHAT_LENGTH, type RoomSnapshot } from '@bokstavsjakt/protocol';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { listBlocks, setBlock } from '@/api/blocks';
import { ApiError } from '@/api/errors';
import { callRpc } from '@/api/rpc';
import { Button } from '@/components/Button';
import { Dialog } from '@/components/Dialog';
import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { showToast } from '@/components/Toast';
import { errorMessage, useLanguage, useT, type Translate } from '@/i18n';
import type { Language } from '@/stores/settings';
import type { ChatEntry } from '@/realtime/roomReducer';
import { useRoom } from '@/stores/room';
import { useTheme } from '@/theme/useTheme';
import { useAgeConfirmed } from '@/stores/session';

import { ReportSheet, type ReportTarget } from '../moderation/ReportSheet';
import { reportSnapshot } from '../moderation/snapshot';

/** Lines shown in the panel (the store keeps the last 100). */
export const VISIBLE_LINES = 20;

const codeOf = (err: unknown) => (err instanceof ApiError ? err.code : 'unknown');

/** The users whose chat is hidden for me (mute or block, FR-092); loaded once per mount. */
function useHiddenUsers(): [ReadonlySet<string>, (userId: string) => void] {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    let alive = true;
    listBlocks().then(
      (blocks) => {
        if (alive) setHidden((prev) => new Set([...prev, ...blocks.map((b) => b.userId)]));
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, []);
  const add = (userId: string) => setHidden((prev) => new Set([...prev, userId]));
  return [hidden, add];
}

function messageText(entry: ChatEntry, language: Language, t: Translate): string {
  if (entry.text !== null) return entry.text;
  const phrase = entry.phraseId ? getQuickPhrase(entry.phraseId) : undefined;
  if (!phrase) return t('chat.unknownPhrase');
  return phraseText(phrase, language);
}

export interface ChatPanelProps {
  snapshot: RoomSnapshot;
  /** Lines shown (fewer in the results footer). */
  maxLines?: number;
}

/**
 * Room chat (FR-080–FR-083, BJ-222) for the lobby and between rounds; never rendered while
 * answering. Snabbfraser always (unless the room has chat off), free text only in `free` rooms
 * (120 characters, counter). Messages of muted / blocked users are hidden; a long press on a
 * message offers Rapportera (with the message as snapshot) and Tysta.
 */
export function ChatPanel({ snapshot, maxLines = VISIBLE_LINES }: ChatPanelProps) {
  const t = useT();
  const language = useLanguage();
  const { spacing } = useTheme();
  const chat = useRoom((s) => s.data?.chat);
  const [hidden, hide] = useHiddenUsers();
  const [picker, setPicker] = useState(false);
  const [draft, setDraft] = useState('');
  const [selected, setSelected] = useState<ChatEntry | null>(null);
  const [report, setReport] = useState<(ReportTarget & { snapshot: string }) | null>(null);
  const mode = snapshot.room.settings.chatMode;
  const roomId = snapshot.room.id;
  const names = useMemo(
    () => new Map(snapshot.players.map((p) => [p.userId, p.nickname])),
    [snapshot.players],
  );
  const nameOf = (userId: string) => names.get(userId) ?? t('review.formerPlayer');
  // BJ-399: under 13 never sees free text, only quick phrases (the server also turns free chat
  // off when such a player is seated; this covers lines already in flight).
  const adult = useAgeConfirmed();
  const lines = (chat ?? [])
    .filter((m) => !hidden.has(m.userId) && (adult || m.text === null))
    .slice(-maxLines);

  if (mode === 'off') {
    return (
      <Text variant="caption" color="textMuted" center testID="chat-off">
        {t('error.chat_off')}
      </Text>
    );
  }

  const send = async (payload: { phraseId: string } | { text: string }) => {
    try {
      await callRpc('send_chat', { roomId, ...payload });
      return true;
    } catch (err) {
      showToast(errorMessage(t, codeOf(err)), 'error');
      return false;
    }
  };

  const sendText = async () => {
    const text = draft.trim();
    if (!text) return;
    if (await send({ text })) setDraft('');
  };

  // The report dialog (BJ-231) with "Chattmeddelande" preselected; the snapshot is the player's
  // nickname and their recent lines in memory (docs/design/18), never stored elsewhere.
  const openReport = (entry: ChatEntry) => {
    setSelected(null);
    const nickname = nameOf(entry.userId);
    const theirs = (chat ?? [])
      .filter((m) => m.userId === entry.userId)
      .map((m) => messageText(m, language, t));
    setReport({
      userId: entry.userId,
      nickname,
      snapshot: reportSnapshot({ nickname, chat: theirs }),
    });
  };

  const mute = async (entry: ChatEntry) => {
    setSelected(null);
    hide(entry.userId);
    try {
      await setBlock(entry.userId, 'mute');
      showToast(t('chat.muted', { name: nameOf(entry.userId) }), 'success');
    } catch (err) {
      showToast(errorMessage(t, codeOf(err)), 'error');
    }
  };

  return (
    <View testID="chat-panel" style={{ gap: spacing.xs }}>
      <View accessibilityRole="list" accessibilityLabel={t('chat.title')}>
        {lines.length === 0 ? (
          <Text variant="caption" color="textMuted">
            {t('chat.empty')}
          </Text>
        ) : (
          lines.map((m, i) => {
            const mine = m.userId === snapshot.me.userId;
            const line = t('chat.line', {
              name: nameOf(m.userId),
              text: messageText(m, language, t),
            });
            return (
              <Pressable
                key={`${m.sentAt}-${i}`}
                accessibilityRole={mine ? 'text' : 'button'}
                accessibilityLabel={line}
                accessibilityHint={mine ? undefined : t('chat.longPressHint')}
                disabled={mine}
                onLongPress={() => setSelected(m)}
                style={{ minHeight: 28, justifyContent: 'center' }}
              >
                <Text variant="caption">{line}</Text>
              </Pressable>
            );
          })
        )}
      </View>
      {mode === 'free' && adult ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <TextField
              label={t('chat.placeholder')}
              value={draft}
              onChangeText={setDraft}
              maxLength={MAX_CHAT_LENGTH}
              showCounter
              returnKeyType="send"
              onSubmitEditing={() => void sendText()}
            />
          </View>
          <Button variant="tertiary" label={t('chat.send')} onPress={() => void sendText()} />
        </View>
      ) : null}
      <Button variant="tertiary" label={t('chat.phrases')} onPress={() => setPicker(true)} />
      <Sheet
        visible={picker}
        title={t('chat.phrases')}
        onDismiss={() => setPicker(false)}
        dismissLabel={t('common.close')}
        testID="phrase-picker"
      >
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {QUICK_PHRASES.map((p) => (
            <Button
              key={p.id}
              variant="tertiary"
              label={phraseText(p, language)}
              onPress={() => {
                setPicker(false);
                void send({ phraseId: p.id });
              }}
            />
          ))}
        </View>
      </Sheet>
      <Dialog
        visible={selected !== null}
        title={selected ? nameOf(selected.userId) : ''}
        body={selected ? messageText(selected, language, t) : undefined}
        onDismiss={() => setSelected(null)}
        dismissLabel={t('common.close')}
        actions={
          selected ? (
            <>
              <Button
                variant="tertiary"
                label={t('chat.mute')}
                onPress={() => void mute(selected)}
              />
              <Button
                variant="danger"
                label={t('chat.report')}
                onPress={() => openReport(selected)}
              />
            </>
          ) : null
        }
      />
      <ReportSheet
        target={report}
        roomId={roomId}
        snapshot={report?.snapshot}
        initialReason="chat"
        onClose={() => setReport(null)}
      />
    </View>
  );
}
