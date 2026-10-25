import React, { useEffect, useState } from 'react';
import { X, Key, CheckCircle, AlertTriangle, ExternalLink, Loader2, ShieldCheck, Info } from 'lucide-react';
import type { AppSettings } from '../types';
import { api } from '../services/api';

interface TokenModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings | null;
  onSettingsSaved: (updated: AppSettings) => void;
}

export const TokenModal: React.FC<TokenModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSettingsSaved,
}) => {
  const [tokenInput, setTokenInput] = useState(settings?.raw_token || '');
  const [contentTokenInput, setContentTokenInput] = useState('');
  const [demoMode, setDemoMode] = useState(settings?.demo_mode ?? true);
  const [labelWidth, setLabelWidth] = useState(settings?.label_width || 58);
  const [labelHeight, setLabelHeight] = useState(settings?.label_height || 40);

  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    valid?: boolean;
    message?: string;
  } | null>(null);

  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setTokenInput((current) => current || settings.raw_token || '');
    setDemoMode(settings.demo_mode);
    setLabelWidth(settings.label_width || 58);
    setLabelHeight(settings.label_height || 40);
  }, [settings]);

  if (!isOpen) return null;

  const handleTestToken = async () => {
    if (!tokenInput.trim()) {
      setTestResult({ valid: false, message: 'Лутфан аввал токенро ворид кунед' });
      return;
    }

    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await api.testToken(tokenInput.trim());
      setTestResult(res);
      if (res.valid) {
        setDemoMode(false);
      }
    } catch (err: any) {
      setTestResult({
        valid: false,
        message: err.message || 'Хатогӣ ҳангоми пайвастшавӣ ба Wildberries',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await api.updateSettings({
        ...(tokenInput.trim() ? { wb_token: tokenInput.trim() } : {}),
        ...(contentTokenInput.trim() ? { wb_content_token: contentTokenInput.trim() } : {}),
        demo_mode: demoMode,
        label_width: labelWidth,
        label_height: labelHeight,
      });
      onSettingsSaved(res.settings);
      setContentTokenInput('');
      onClose();
    } catch (err: any) {
      alert(err.message || 'Хатогӣ ҳангоми сабти танзимот');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 no-print">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[calc(100vh-2rem)] flex flex-col overflow-hidden border border-slate-200 animate-in fade-in duration-200">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-purple-100 text-purple-700 rounded-lg">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900 text-base">Танзимоти Wildberries API</h2>
              <p className="text-xs text-slate-500">Токени дастрасӣ ва параметрҳои чоп</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          {/* Important Instruction Banner */}
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1 leading-relaxed">
              <p className="font-bold">Муҳим: Навъи токени дуруст дар Wildberries</p>
              <p>
                Дар кабинети WB (Настройки &rarr; Доступ к API) ҳангоми сохтани токен навъи <b>«Стандартный токен»</b> (на «Сервисный токен»)-ро интихоб намуда, бахши <b>«Маркетплейс»</b>-ро фаъол кунед.
              </p>
            </div>
          </div>

          {/* Token Input */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Wildberries API Token (Калиди Стандартӣ):
            </label>
            <div className="space-y-2">
              <textarea
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Токени худро аз кабинети шахсии WB инҷо ворид кунед (eyJhbGciOi...)"
                rows={3}
                className="w-full text-xs font-mono p-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-all resize-none"
              />
              <div className="flex justify-between items-center text-xs">
                <a
                  href="https://seller.wildberries.ru/supplier-settings/access-to-api"
                  target="_blank"
                  rel="noreferrer"
                  className="text-purple-600 hover:text-purple-700 font-medium inline-flex items-center gap-1"
                >
                  Гирифтани токен дар WB Seller <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={handleTestToken}
                  disabled={isTesting || !tokenInput.trim()}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {isTesting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5 text-purple-600" />}
                  Санҷиши токен
                </button>
              </div>
            </div>

            {/* Test result display */}
            {testResult && (
              <div
                className={`mt-2 p-3 rounded-xl text-xs flex items-start gap-2 ${
                  testResult.valid
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                {testResult.valid ? (
                  <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-semibold">{testResult.valid ? 'Муваффақ!' : 'Хатои санҷиш'}</p>
                  <p className="whitespace-pre-wrap">{testResult.message}</p>
                </div>
              </div>
            )}
          </div>

          {/* Optional separate token for downloading the complete product catalog */}
          <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl space-y-2">
            <div>
              <label className="block text-xs font-bold text-indigo-950 mb-1">
                Токени алоҳида барои каталоги молҳо (Контент)
              </label>
              <p className="text-[11px] text-indigo-800 leading-relaxed">
                Барои гирифтани ҳамаи карточкаҳо токени «Контент» ё «Продвижение»-ро ворид кунед. Он алоҳида нигоҳ дошта мешавад ва токени Маркетплейсро иваз намекунад.
              </p>
            </div>
            <input
              type="password"
              autoComplete="new-password"
              value={contentTokenInput}
              onChange={(e) => setContentTokenInput(e.target.value)}
              placeholder={settings?.has_content_token ? `Сабт шудааст (${settings.content_token_masked}); холӣ монед барои нигоҳ доштан` : 'Токени дорои ҳуқуқи Контент-ро ворид кунед'}
              className="w-full px-3 py-2 text-xs font-mono border border-indigo-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>

          {/* Label Size Settings */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Андозаи термоэтикеткаҳо барои чоп:
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label
                className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                  labelWidth === 58 && labelHeight === 40
                    ? 'border-purple-600 bg-purple-50/60 ring-2 ring-purple-500/20'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="label_size"
                  checked={labelWidth === 58 && labelHeight === 40}
                  onChange={() => {
                    setLabelWidth(58);
                    setLabelHeight(40);
                  }}
                  className="text-purple-600 focus:ring-purple-500 cursor-pointer"
                />
                <div>
                  <p className="text-xs font-bold text-slate-800">58 × 40 мм</p>
                  <p className="text-[11px] text-slate-500">Стандарти асосии Wildberries</p>
                </div>
              </label>

              <label
                className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                  labelWidth === 40 && labelHeight === 30
                    ? 'border-purple-600 bg-purple-50/60 ring-2 ring-purple-500/20'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="label_size"
                  checked={labelWidth === 40 && labelHeight === 30}
                  onChange={() => {
                    setLabelWidth(40);
                    setLabelHeight(30);
                  }}
                  className="text-purple-600 focus:ring-purple-500 cursor-pointer"
                />
                <div>
                  <p className="text-xs font-bold text-slate-800">40 × 30 мм</p>
                  <p className="text-[11px] text-slate-500">Андозаи хурди фишурда</p>
                </div>
              </label>
            </div>
          </div>

          {/* Demo Mode Toggle */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-800">Реҷаи санҷишӣ (Demo Mode)</p>
              <p className="text-[11px] text-slate-500">
                Заказҳои санҷишӣ ва генерацияи штрихкодҳо бе ниёз ба токени фаъол
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={demoMode}
                onChange={(e) => setDemoMode(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
            </label>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
          >
            Бекор кардан
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="px-5 py-2 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 rounded-xl shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Сабт намудан
          </button>
        </div>
      </div>
    </div>
  );
};
