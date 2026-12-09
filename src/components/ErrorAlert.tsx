import React from 'react';
import { AlertCircle, ShieldAlert, WifiOff, X } from 'lucide-react';
import { AppErrorInfo } from '../types/invoice';

interface ErrorAlertProps {
  error: AppErrorInfo;
  onDismiss?: () => void;
}

export const ErrorAlert: React.FC<ErrorAlertProps> = ({ error, onDismiss }) => {
  const Icon =
    error.category === 'network'
      ? WifiOff
      : error.category === 'permission'
        ? ShieldAlert
        : AlertCircle;

  const isWarning = error.category === 'network';

  return (
    <div
      role="alert"
      className={`rounded-lg border px-4 py-3 text-sm ${
        isWarning
          ? 'border-amber-300 bg-amber-50 text-amber-950'
          : 'border-red-300 bg-red-50 text-red-950'
      }`}
    >
      <div className="flex items-start gap-3">
        <Icon
          className={`mt-0.5 h-5 w-5 shrink-0 ${
            isWarning ? 'text-amber-700' : 'text-red-700'
          }`}
        />
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{error.title}</div>
          <p className="mt-0.5 leading-relaxed">{error.message}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs opacity-80">
            <span className="font-mono">รหัสอ้างอิง: {error.code}</span>
            {error.detail && error.detail !== error.message && (
              <>
                <span aria-hidden="true">·</span>
                <span className="break-all">{error.detail}</span>
              </>
            )}
          </div>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="ปิดข้อความแจ้งเตือน"
            className="rounded-md p-1.5 hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
};
