import { useState, type FormEvent } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Crown,
  Play,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  AddCustomThemePayload,
  ClientRoomState,
  RoomSettings,
  RoundsOption,
  SecondsPerItemOption,
} from '../../shared/gameTypes.ts';
import { AvatarBadge } from './AvatarBadge.tsx';

interface LobbyScreenProps {
  room: ClientRoomState;
  errorMessage: string | null;
  onUpdateSettings: (patch: Partial<RoomSettings>) => Promise<unknown>;
  onAddCustomTheme: (payload: AddCustomThemePayload) => Promise<{ ok: boolean; error?: string }>;
  onRemoveCustomTheme: (themeId: string) => Promise<unknown>;
  onStartGame: () => Promise<unknown>;
  onNotify: (msg: string) => void;
}

interface CatalogThemeItem {
  id: string;
  title: string;
  category: string;
  itemCount: number;
}

const ROUNDS_OPTIONS: RoundsOption[] = [3, 5, 7];
const SECONDS_OPTIONS: SecondsPerItemOption[] = [10, 15, 20];

export function LobbyScreen({
  room,
  errorMessage,
  onUpdateSettings,
  onAddCustomTheme,
  onRemoveCustomTheme,
  onStartGame,
  onNotify,
}: LobbyScreenProps) {
  const isHost = room.meId === room.hostId;
  const connectedPlayers = room.players.filter((p) => p.connected);
  const isSolo = connectedPlayers.length <= 1;

  const [copied, setCopied] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customItems, setCustomItems] = useState<string[]>(['', '', '', '', '']);
  const [customError, setCustomError] = useState<string | null>(null);
  const [savingTheme, setSavingTheme] = useState(false);

  const [search, setSearch] = useState('');
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogThemes, setCatalogThemes] = useState<CatalogThemeItem[]>([]);
  const [catalogCategory, setCatalogCategory] = useState<string>('Todos');

  const shareUrl = `${window.location.origin}/sala/${room.code}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = shareUrl;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopied(true);
    onNotify('Link da sala copiado! Compartilhe com seus amigos.');
    window.setTimeout(() => setCopied(false), 2400);
  };

  const handleOpenCatalog = async () => {
    setCatalogOpen(true);
    if (catalogThemes.length > 0) return;
    setCatalogLoading(true);
    try {
      const res = await fetch('/api/themes/catalog');
      if (res.ok) {
        const data = (await res.json()) as { themes: CatalogThemeItem[] };
        setCatalogThemes(data.themes);
      }
    } finally {
      setCatalogLoading(false);
    }
  };

  const handleCustomItemChange = (index: number, value: string) => {
    setCustomItems((prev) => prev.map((item, i) => (i === index ? value : item)));
    if (customError) setCustomError(null);
  };

  const handleAddItemField = () => {
    if (customItems.length < 10) {
      setCustomItems((prev) => [...prev, '']);
    }
  };

  const handleRemoveItemField = (index: number) => {
    if (customItems.length > 5) {
      setCustomItems((prev) => prev.filter((_, i) => i !== index));
    }
  };

  const handleSaveCustomTheme = async (e: FormEvent) => {
    e.preventDefault();
    if (savingTheme) return;

    const cleanedItems = customItems.map((i) => i.trim()).filter(Boolean);
    if (customTitle.trim().length < 3) {
      setCustomError('Dê um título com pelo menos 3 letras para o tema.');
      return;
    }
    if (cleanedItems.length < 5) {
      setCustomError('Preencha pelo menos 5 itens distintos para o sorteio.');
      return;
    }

    setSavingTheme(true);
    setCustomError(null);
    try {
      const res = await onAddCustomTheme({
        title: customTitle.trim(),
        items: cleanedItems,
      });
      if (res.ok) {
        setCustomTitle('');
        setCustomItems(['', '', '', '', '']);
        setComposerOpen(false);
        onNotify('Tema personalizado adicionado à fila da partida.');
      } else if (res.error) {
        setCustomError(res.error);
      }
    } finally {
      setSavingTheme(false);
    }
  };

  const categories = ['Todos', ...Array.from(new Set(catalogThemes.map((t) => t.category)))];
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const query = normalize(search.trim());
  const filteredCatalog = catalogThemes.filter(t =>
    (catalogCategory === 'Todos' || t.category === catalogCategory) && normalize(t.title).includes(query)
  );

  return (
    <div className="mx-auto w-full max-w-[1160px] px-4 py-6 sm:px-6 lg:py-10">
      {/* Top Room Banner */}
      <section className="rounded-2xl border border-[#2A2F3A] bg-[#181B20] p-5 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium text-zinc-400">
              Sala de espera · {connectedPlayers.length}{' '}
              {connectedPlayers.length === 1 ? 'jogador conectado' : 'jogadores conectados'}
            </p>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
              <h1 className="font-mono text-3xl font-bold tracking-[0.2em] text-white sm:text-4xl">
                {room.code}
              </h1>
              <span className="text-sm text-zinc-400 truncate max-w-[260px] sm:max-w-sm">
                /sala/{room.code}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#2A2F3A] bg-[#1E2229] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:border-[#10B981] hover:text-[#10B981] whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-[#10B981]" />
                  Link copiado
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copiar Link da Sala
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-3 text-sm text-[#FCD34D]"
        >
          {errorMessage}
        </div>
      )}

      {/* Main 2-column Lobby Workspace */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Connected Players */}
        <section className="lg:col-span-5 rounded-2xl border border-[#2A2F3A] bg-[#181B20] p-5 sm:p-6">
          <div className="flex items-center justify-between border-b border-[#2A2F3A] pb-4">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#10B981]" />
              <h2 className="font-display text-lg font-bold text-white">Jogadores na sala</h2>
            </div>
            <span className="font-mono text-xs text-zinc-400 tabular-nums">
              {connectedPlayers.length}/12
            </span>
          </div>

          <ul className="mt-4 divide-y divide-[#2A2F3A]">
            {room.players.map((player) => {
              const isMe = player.id === room.meId;
              return (
                <li
                  key={player.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarBadge
                      emoji={player.avatarEmoji}
                      color={player.avatarColor}
                      size="sm"
                      dimmed={!player.connected}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {player.name}
                        {isMe && <span className="ml-1.5 font-normal text-zinc-400">(Você)</span>}
                      </p>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-zinc-400">
                        {player.isHost && (
                          <span className="inline-flex items-center gap-1 font-medium text-[#F59E0B]">
                            <Crown className="h-3 w-3" />
                            Anfitrião
                          </span>
                        )}
                        {player.isHost && !player.connected && <span aria-hidden="true">·</span>}
                        {!player.connected && (
                          <span className="text-zinc-500">Reconectando...</span>
                        )}
                        {!player.isHost && player.connected && <span>Pronto</span>}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {isSolo && (
            <p className="mt-5 border-t border-[#2A2F3A] pt-4 text-xs leading-relaxed text-zinc-400">
              Convide amigos usando o link acima ou inicie agora para testar o fluxo no modo solo (sem votação).
            </p>
          )}
        </section>

        {/* Right: Host Settings + Custom Theme Queue + Start */}
        <section className="lg:col-span-7 space-y-6">
          <div className="rounded-2xl border border-[#2A2F3A] bg-[#181B20] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A2F3A] pb-4">
              <h2 className="font-display text-lg font-bold text-white">Regras da partida</h2>
              <span className="text-xs text-zinc-400">
                {isHost ? 'Você controla as opções' : 'Definido pelo anfitrião'}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              {/* Number of rounds */}
              <div>
                <p className="text-sm font-medium text-zinc-200">Número de rodadas</p>
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {ROUNDS_OPTIONS.map((opt) => {
                    const active = room.settings.totalRounds === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={!isHost}
                        onClick={() => onUpdateSettings({ totalRounds: opt })}
                        className={`min-h-[44px] rounded-xl border font-mono text-sm font-semibold tabular-nums transition-colors whitespace-nowrap ${
                          active
                            ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                            : 'border-[#2A2F3A] bg-[#0F1115] text-zinc-300 hover:border-zinc-500'
                        } disabled:cursor-default disabled:opacity-80`}
                      >
                        {opt} rodadas
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Seconds per item */}
              <div>
                <p className="text-sm font-medium text-zinc-200">Tempo por item</p>
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {SECONDS_OPTIONS.map((opt) => {
                    const active = room.settings.secondsPerItem === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={!isHost}
                        onClick={() => onUpdateSettings({ secondsPerItem: opt })}
                        className={`min-h-[44px] rounded-xl border font-mono text-sm font-semibold tabular-nums transition-colors whitespace-nowrap ${
                          active
                            ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                            : 'border-[#2A2F3A] bg-[#0F1115] text-zinc-300 hover:border-zinc-500'
                        } disabled:cursor-default disabled:opacity-80`}
                      >
                        {opt}s
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Theme Bank & Custom Queue */}
            <div className="mt-6 border-t border-[#2A2F3A] pt-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-bold text-white">
                    Temas da partida
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Fila personalizada entra primeiro · Depois sorteio automático entre{' '}
                    <span className="font-mono text-zinc-200 tabular-nums">
                      {room.builtInThemeCount}
                    </span>{' '}
                    temas em português
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleOpenCatalog}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#2A2F3A] bg-[#0F1115] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-500 transition-colors whitespace-nowrap"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-zinc-400" />
                    Ver temas ({room.builtInThemeCount})
                  </button>

                  {isHost && (
                    <button
                      type="button"
                      onClick={() => setComposerOpen((v) => !v)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#10B981]/50 bg-[#10B981]/10 px-3.5 py-2 text-xs font-semibold text-[#10B981] hover:bg-[#10B981]/20 transition-colors whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {composerOpen ? 'Fechar criador' : 'Criar tema'}
                    </button>
                  )}
                </div>
              </div>

              {/* Queued Custom Themes List */}
              {room.customThemeQueue.length > 0 && (
                <ul className="mt-4 space-y-2">
                  {room.customThemeQueue.map((theme, idx) => (
                    <li
                      key={theme.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">
                          <span className="mr-2 font-mono text-xs text-[#F59E0B] tabular-nums">
                            #{idx + 1}
                          </span>
                          {theme.title}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-400">
                          {theme.items.length} itens cadastrados · Criado por {theme.createdBy}
                        </p>
                      </div>
                      {isHost && (
                        <button
                          type="button"
                          onClick={() => onRemoveCustomTheme(theme.id)}
                          aria-label={`Remover tema ${theme.title}`}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-[#1E2229] hover:text-rose-400 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {/* Custom Theme Inline Composer (Host only) */}
              {isHost && composerOpen && (
                <form
                  onSubmit={handleSaveCustomTheme}
                  className="mt-4 rounded-xl border border-[#2A2F3A] bg-[#0F1115] p-4 sm:p-5 space-y-4"
                >
                  <div>
                    <label
                      htmlFor="custom-theme-title"
                      className="block text-xs font-medium text-zinc-300"
                    >
                      Título do tema personalizado
                    </label>
                    <input
                      id="custom-theme-title"
                      type="text"
                      maxLength={80}
                      value={customTitle}
                      onChange={(e) => {
                        setCustomTitle(e.target.value);
                        if (customError) setCustomError(null);
                      }}
                      placeholder="Ex: Melhores séries para maratonar no domingo"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#2A2F3A] bg-[#181B20] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#10B981] focus:outline-none"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-zinc-300">
                        Itens do sorteio (mínimo 5, máximo 10)
                      </span>
                      {customItems.length < 10 && (
                        <button
                          type="button"
                          onClick={handleAddItemField}
                          className="text-xs font-medium text-[#10B981] hover:underline"
                        >
                          + Adicionar item
                        </button>
                      )}
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {customItems.map((val, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <span className="w-5 text-right font-mono text-xs text-zinc-500 tabular-nums">
                            {idx + 1}.
                          </span>
                          <input
                            type="text"
                            maxLength={70}
                            value={val}
                            onChange={(e) => handleCustomItemChange(idx, e.target.value)}
                            placeholder={`Item ${idx + 1}`}
                            className="h-9 w-full rounded-lg border border-[#2A2F3A] bg-[#181B20] px-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#10B981] focus:outline-none"
                          />
                          {customItems.length > 5 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveItemField(idx)}
                              aria-label={`Remover item ${idx + 1}`}
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-200"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {customError && <p className="text-xs text-[#FCD34D]">{customError}</p>}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setComposerOpen(false)}
                      className="min-h-[40px] rounded-lg px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={savingTheme}
                      className="min-h-[40px] rounded-lg bg-[#10B981] px-4 py-2 text-xs font-bold text-[#071510] hover:bg-[#0EA472] disabled:opacity-50"
                    >
                      {savingTheme ? 'Adicionando...' : 'Adicionar à fila'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* Primary Start Action */}
          <div className="rounded-2xl border border-[#2A2F3A] bg-[#181B20] p-5 sm:p-6">
            {isHost ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-display text-base font-bold text-white">
                    {isSolo ? 'Pronto para testar sozinho?' : 'Tudo pronto para começar?'}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {isSolo
                      ? 'Com 1 jogador na sala, a votação é pulada automaticamente ao final de cada rodada.'
                      : `${room.settings.totalRounds} rodadas · ${room.settings.secondsPerItem}s por item · ${connectedPlayers.length} jogadores`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onStartGame()}
                  className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#10B981] px-6 py-3 font-display text-sm font-bold text-[#071510] transition-colors duration-150 hover:bg-[#0EA472] whitespace-nowrap"
                >
                  <Play className="h-4 w-4 fill-current" />
                  {isSolo ? 'Iniciar Teste Solo' : 'Iniciar Partida'}
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="font-display text-base font-bold text-white">
                    Aguardando o anfitrião iniciar
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {room.settings.totalRounds} rodadas · {room.settings.secondsPerItem}s por item
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Built-in Theme Catalog Modal */}
      {catalogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="catalog-title"
          onClick={() => setCatalogOpen(false)}
        >
          <div
            className="flex max-h-[82vh] w-full max-w-2xl flex-col rounded-2xl border border-[#2A2F3A] bg-[#181B20]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#2A2F3A] px-6 py-4">
              <div>
                <h2 id="catalog-title" className="font-display text-lg font-bold text-white">
                  Banco de temas embutidos ({room.builtInThemeCount})
                </h2>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Os 5 itens de cada tema permanecem secretos até a rodada começar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCatalogOpen(false)}
                aria-label="Fechar lista de temas"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-[#1E2229] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center gap-3 px-6 pt-3">
              <input type="search" value={search} onChange={e => setSearch(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/20 px-3 py-2 text-sm text-white"
                placeholder="Buscar tema" aria-label="Buscar tema" />
              <span className="text-xs text-zinc-400" aria-live="polite">{filteredCatalog.length} de {catalogThemes.length}</span>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#2A2F3A] px-6 py-3">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCatalogCategory(cat)}
                  className={`min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    catalogCategory === cat
                      ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/40'
                      : 'bg-[#0F1115] text-zinc-400 border border-[#2A2F3A] hover:text-zinc-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              {catalogLoading ? (
                <p className="py-8 text-center text-sm text-zinc-400">Carregando temas...</p>
              ) : (
                <ul className="divide-y divide-[#2A2F3A]">
                  {filteredCatalog.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-4 py-3">
                      <span className="text-sm font-medium text-zinc-100">{t.title}</span>
                      <span className="shrink-0 text-xs text-zinc-400 whitespace-nowrap">
                        {t.category} · {t.itemCount} itens
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
