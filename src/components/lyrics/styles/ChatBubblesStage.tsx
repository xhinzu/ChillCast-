'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { SyncedLyricLine } from '@/lib/lyrics/providers/types';
import {
  DEFAULT_CHAT_BUBBLES_SETTINGS,
  type ChatBubblesStyleSettings,
} from '@/lib/lyrics/settings';
import { getEmojiForLyricWord } from '@/lib/lyrics/emojiMap';
import { findEmojisInText, StyledLyricEmoji } from '@/components/lyrics/visuals/StyledLyricEmoji';
import { useAuth } from '@/context/AuthContext';
import { getDiscordStatus, isTauri, type DiscordConnectionStatus } from '@/lib/desktop';

interface ChatBubblesStageProps {
  lines: SyncedLyricLine[];
  activeLineIndex: number;
  chatBubblesSettings?: ChatBubblesStyleSettings;
  textSize?: number;
  trackTitle?: string;
  trackArtist?: string;
  artworkUrl?: string;
  isInstrumental?: boolean;
}

function formatMsgTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function pickLineReaction(text: string, lineIdx: number): string | null {
  const words = text.trim().split(/\s+/);
  for (const w of words) {
    const em = getEmojiForLyricWord(w);
    if (em) return em;
  }
  const fallbacks = ['❤️', '🔥', '✨', '🎵', '😭'];
  if (lineIdx % 3 === 0) return fallbacks[lineIdx % fallbacks.length];
  return null;
}

export default function ChatBubblesStage({
  lines,
  activeLineIndex,
  chatBubblesSettings = DEFAULT_CHAT_BUBBLES_SETTINGS,
  textSize = 100,
  trackTitle = 'MyuJiku',
  isInstrumental = false,
}: ChatBubblesStageProps) {
  const cb = { ...DEFAULT_CHAT_BUBBLES_SETTINGS, ...chatBubblesSettings };
  const scale = Math.max(0.7, Math.min(1.5, textSize / 100));
  const { user, profile } = useAuth();
  const [discordUser, setDiscordUser] = useState<{ name: string; avatarUrl?: string } | null>(null);

  useEffect(() => {
    if (!isTauri()) return;
    getDiscordStatus()
      .then((st: DiscordConnectionStatus) => {
        if (st.status === 'Connected') {
          const data = st.data as { displayName?: string; username?: string; id?: string; avatar?: string };
          const avatarUrl =
            data.id && data.avatar
              ? `https://cdn.discordapp.com/avatars/${data.id}/${data.avatar}.png?size=128`
              : undefined;
          setDiscordUser({
            name: data.displayName || data.username || 'Discord User',
            avatarUrl,
          });
        }
      })
      .catch(() => {});
  }, []);

  const accountName =
    cb.rightName.trim() ||
    discordUser?.name ||
    profile?.display_name ||
    (user?.email ? user.email.split('@')[0] : '') ||
    'You';
  const userAvatar = discordUser?.avatarUrl || profile?.avatar_url || null;
  const peerName = cb.leftName.trim() || 'MyuJiku';

  const themeTokens = useMemo(() => {
    switch (cb.theme) {
      case 'instagram':
        return {
          containerBg: '#ffffff',
          headerBg: '#ffffff',
          headerBorder: '#e4e4e7',
          headerText: '#09090b',
          headerSub: '#71717a',
          leftBg: '#efefef',
          leftText: '#09090b',
          rightBg: 'linear-gradient(135deg, #8b5cf6 0%, #d946ef 100%)',
          rightText: '#ffffff',
          metaText: '#71717a',
          inputBg: '#f4f4f5',
          badgeBg: '#ffffff',
        };
      case 'whatsapp':
        return {
          containerBg: '#efeae2',
          headerBg: '#075e54',
          headerBorder: '#064e46',
          headerText: '#ffffff',
          headerSub: '#d1fae5',
          leftBg: '#ffffff',
          leftText: '#111b21',
          rightBg: '#d9fdd3',
          rightText: '#111b21',
          metaText: '#667781',
          inputBg: '#ffffff',
          badgeBg: '#ffffff',
        };
      case 'snapchat':
        return {
          containerBg: '#ffffff',
          headerBg: '#ffffff',
          headerBorder: '#e5e7eb',
          headerText: '#09090b',
          headerSub: '#6b7280',
          leftBg: '#ffffff',
          leftText: '#09090b',
          rightBg: '#ffffff',
          rightText: '#09090b',
          metaText: '#9ca3af',
          inputBg: '#f3f4f6',
          badgeBg: '#f9fafb',
        };
      case 'messenger':
        return {
          containerBg: '#ffffff',
          headerBg: '#ffffff',
          headerBorder: '#e5e7eb',
          headerText: '#050505',
          headerSub: '#65676b',
          leftBg: '#e4e6eb',
          leftText: '#050505',
          rightBg: 'linear-gradient(135deg, #0084ff 0%, #a855f7 100%)',
          rightText: '#ffffff',
          metaText: '#65676b',
          inputBg: '#f0f2f5',
          badgeBg: '#ffffff',
        };
      case 'imessage_dark':
        return {
          containerBg: '#000000',
          headerBg: '#111114',
          headerBorder: '#27272a',
          headerText: '#ffffff',
          headerSub: '#a1a1aa',
          leftBg: '#262629',
          leftText: '#f4f4f5',
          rightBg: '#0a84ff',
          rightText: '#ffffff',
          metaText: '#71717a',
          inputBg: '#18181b',
          badgeBg: '#27272a',
        };
      case 'discord_dark':
        return {
          containerBg: '#313338',
          headerBg: '#2b2d31',
          headerBorder: '#1e1f22',
          headerText: '#f2f3f5',
          headerSub: '#949ba4',
          leftBg: '#383a40',
          leftText: '#dbdee1',
          rightBg: '#5865f2',
          rightText: '#ffffff',
          metaText: '#949ba4',
          inputBg: '#383a40',
          badgeBg: '#2b2d31',
        };
      case 'imessage_light':
      default:
        return {
          containerBg: '#f4f4f7',
          headerBg: '#ffffff',
          headerBorder: '#e4e4e7',
          headerText: '#09090b',
          headerSub: '#71717a',
          leftBg: '#e5e5ea',
          leftText: '#09090b',
          rightBg: '#007aff',
          rightText: '#ffffff',
          metaText: '#71717a',
          inputBg: '#ffffff',
          badgeBg: '#ffffff',
        };
    }
  }, [cb.theme]);

  const radiusClass =
    cb.bubbleShape === 'pill'
      ? 'rounded-full'
      : cb.bubbleShape === 'sharp'
      ? 'rounded-md'
      : 'rounded-2xl';

  const maxMsgs = cb.visibleMessages || 6;
  const currentIdx = activeLineIndex >= 0 ? activeLineIndex : -1;

  const visibleHistory =
    lines.length === 0 || currentIdx < 0
      ? []
      : (() => {
          const startIdx = Math.max(0, currentIdx - maxMsgs + 1);
          return lines.slice(startIdx, currentIdx + 1).map((line, offset) => {
            const realIdx = startIdx + offset;
            const isRight =
              cb.turnPattern === 'every_two'
                ? Math.floor(realIdx / 2) % 2 === 1
                : realIdx % 2 === 1;
            const reaction = cb.showReactions ? pickLineReaction(line.text, realIdx) : null;
            return {
              line,
              realIdx,
              isRight,
              isCurrent: realIdx === currentIdx,
              reaction,
            };
          });
        })();

  const nextIdx = currentIdx + 1;
  const hasNext = nextIdx >= 0 && nextIdx < lines.length;
  const nextIsRight =
    cb.turnPattern === 'every_two'
      ? Math.floor(nextIdx / 2) % 2 === 1
      : nextIdx % 2 === 1;

  const activeText = currentIdx >= 0 && lines[currentIdx] ? lines[currentIdx].text : trackTitle;
  const isSnapchat = cb.theme === 'snapchat';

  return (
    <div
      className="relative flex-1 self-stretch w-full h-full min-h-[340px] flex flex-col overflow-hidden select-none"
      style={{ backgroundColor: themeTokens.containerBg }}
    >
      <div className="sr-only" aria-live="polite">
        {activeText}
      </div>

      {/* Chat Header */}
      {cb.showHeader && (
        <div
          className="px-4 sm:px-6 py-2.5 border-b flex items-center justify-between gap-3 shrink-0"
          style={{
            backgroundColor: themeTokens.headerBg,
            borderColor: themeTokens.headerBorder,
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full overflow-hidden bg-zinc-900 shrink-0 border border-black/10">
              <img src="/myujiku-logo.png" alt="MyuJiku" className="w-full h-full object-cover" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold truncate" style={{ color: themeTokens.headerText }}>
                {peerName}
              </p>
              <p className="text-[10px] truncate" style={{ color: themeTokens.headerSub }}>
                {trackTitle} • {isInstrumental ? 'Instrumental' : 'Active now'}
              </p>
            </div>
          </div>

          {/* User's Discord / Account Profile Pill */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] font-semibold hidden sm:inline truncate max-w-[120px]" style={{ color: themeTokens.headerText }}>
              {accountName}
            </span>
            <div className="w-7 h-7 rounded-full overflow-hidden bg-indigo-500 text-white text-[10px] font-bold flex items-center justify-center border border-white/20">
              {userAvatar ? (
                <img src={userAvatar} alt={accountName} className="w-full h-full object-cover" />
              ) : (
                <span>{accountName.slice(0, 2).toUpperCase()}</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Messages Feed */}
      <div className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-4 flex flex-col justify-end gap-3 overflow-hidden">
        {visibleHistory.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-1 opacity-70">
            <p className="text-sm font-semibold" style={{ color: themeTokens.headerText }}>
              {isInstrumental ? 'Instrumental break...' : trackTitle}
            </p>
            <p className="text-xs" style={{ color: themeTokens.metaText }}>
              Waiting for the next message from {peerName}...
            </p>
          </div>
        ) : isSnapchat ? (
          /* Authentic Snapchat Vertical-Bar Chat Layout */
          visibleHistory.map(({ line, realIdx, isRight, isCurrent, reaction }) => (
            <div key={`${realIdx}-${line.start}`} className="flex flex-col items-start gap-0.5">
              <span
                className="text-[10px] font-black uppercase tracking-wider"
                style={{ color: isRight ? '#f43f5e' : '#0ea5e9' }}
              >
                {isRight ? accountName : peerName}
              </span>
              <div
                className={`pl-2.5 border-l-2 py-0.5 flex items-center gap-2 transition-opacity ${
                  isCurrent ? 'opacity-100' : 'opacity-65'
                }`}
                style={{ borderColor: isRight ? '#f43f5e' : '#0ea5e9' }}
              >
                <p
                  className="leading-snug break-words"
                  style={{
                    color: '#09090b',
                    fontSize: `${(isCurrent ? 1.28 : 1.02) * scale}rem`,
                    fontWeight: isCurrent ? 700 : 500,
                  }}
                >
                  {line.text}
                </p>
                {reaction && (
                  <span className="text-sm shrink-0">{reaction}</span>
                )}
              </div>
            </div>
          ))
        ) : (
          /* Standard Bubble Chat Layout (Instagram, WhatsApp, Messenger, iMessage, Discord) */
          visibleHistory.map(({ line, realIdx, isRight, isCurrent, reaction }) => (
            <div
              key={`${realIdx}-${line.start}`}
              className={`flex items-end gap-2 ${isRight ? 'justify-end' : 'justify-start'} transition-all duration-200`}
            >
              {!isRight && (
                <img
                  src="/myujiku-logo.png"
                  alt={peerName}
                  className="w-6 h-6 rounded-full object-cover shrink-0 mb-1"
                />
              )}

              <div className={`relative flex flex-col ${isRight ? 'items-end' : 'items-start'} max-w-[80%]`}>
                <div
                  className={`relative px-4 py-2.5 shadow-sm ${radiusClass} ${
                    isCurrent ? 'scale-100 opacity-100' : 'scale-[0.97] opacity-75'
                  } transition-all duration-200`}
                  style={{
                    background: isRight ? themeTokens.rightBg : themeTokens.leftBg,
                    color: isRight ? themeTokens.rightText : themeTokens.leftText,
                    fontSize: `${(isCurrent ? 1.22 : 1.0) * scale}rem`,
                    fontWeight: isCurrent ? 600 : 500,
                  }}
                >
                  <p className="leading-snug break-words">
                    {line.text}
                    {cb.showEmojis !== false &&
                      findEmojisInText(line.text, 1).map((em) => (
                        <span key={em} className="ml-1.5 inline-block">
                          <StyledLyricEmoji emoji={em} variant="chat" sizePx={Math.round(18 * scale)} />
                        </span>
                      ))}
                  </p>

                  {/* Emoji Reaction Pill */}
                  {reaction && (
                    <span
                      className={`absolute -bottom-2.5 ${isRight ? 'left-2' : 'right-2'} px-1.5 py-0.5 rounded-full text-xs shadow border border-black/10 leading-none`}
                      style={{ backgroundColor: themeTokens.badgeBg }}
                    >
                      {reaction}
                    </span>
                  )}
                </div>

                {cb.showTimestamps && (
                  <span className="text-[10px] mt-1.5 px-1 flex items-center gap-1" style={{ color: themeTokens.metaText }}>
                    <span>{isRight ? accountName : peerName} · {formatMsgTime(line.start)}</span>
                    {isRight && cb.theme === 'whatsapp' && (
                      <span className="text-sky-500 font-bold">✓✓</span>
                    )}
                    {isCurrent && isRight && cb.theme !== 'whatsapp' && <span>· Seen</span>}
                  </span>
                )}
              </div>

              {isRight && (
                <div className="w-6 h-6 rounded-full overflow-hidden bg-indigo-500 text-white text-[9px] font-bold flex items-center justify-center shrink-0 mb-1">
                  {userAvatar ? (
                    <img src={userAvatar} alt={accountName} className="w-full h-full object-cover" />
                  ) : (
                    <span>{accountName.slice(0, 2).toUpperCase()}</span>
                  )}
                </div>
              )}
            </div>
          ))
        )}

        {/* Live Typing Indicator */}
        {cb.showTypingIndicator && hasNext && !isSnapchat && (
          <div className={`flex ${nextIsRight ? 'justify-end' : 'justify-start'} pt-0.5`}>
            <div
              className={`px-3.5 py-2 ${radiusClass} flex items-center gap-1`}
              style={{
                background: nextIsRight ? themeTokens.rightBg : themeTokens.leftBg,
                opacity: 0.72,
              }}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-current animate-bounce" style={{ color: nextIsRight ? themeTokens.rightText : themeTokens.leftText }} />
              <span className="w-1.5 h-1.5 rounded-full bg-current animate-bounce [animation-delay:120ms]" style={{ color: nextIsRight ? themeTokens.rightText : themeTokens.leftText }} />
              <span className="w-1.5 h-1.5 rounded-full bg-current animate-bounce [animation-delay:240ms]" style={{ color: nextIsRight ? themeTokens.rightText : themeTokens.leftText }} />
            </div>
          </div>
        )}
      </div>

      {/* Bottom Input Bar */}
      <div
        className="px-4 sm:px-6 py-2.5 border-t flex items-center gap-2.5 shrink-0"
        style={{
          backgroundColor: themeTokens.headerBg,
          borderColor: themeTokens.headerBorder,
        }}
      >
        <div
          className="flex-1 px-4 py-1.5 rounded-full text-xs truncate"
          style={{ backgroundColor: themeTokens.inputBg, color: themeTokens.metaText }}
        >
          {isSnapchat ? 'Send a chat' : 'Message...'}
        </div>
      </div>
    </div>
  );
}
