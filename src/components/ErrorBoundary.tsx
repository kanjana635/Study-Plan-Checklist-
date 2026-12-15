import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

function parseFriendlyError(rawMessage: string): string {
  try {
    const parsed = JSON.parse(rawMessage) as {
      error?: string;
      operationType?: string;
      path?: string;
    };
    if (parsed && parsed.error) {
      if (parsed.error.toLowerCase().includes('quota exceeded')) {
        return 'ใช้งานโควตาฐานข้อมูลรายวันเต็มแล้ว ระบบจะรีเซ็ตโควตาในวันถัดไป (หลังเที่ยงคืนตามเวลา Pacific)';
      }
      if (
        parsed.error.toLowerCase().includes('permission') ||
        parsed.error.toLowerCase().includes('insufficient')
      ) {
        return `ไม่มีสิทธิ์เข้าถึงข้อมูลในตำแหน่งที่ร้องขอ (${parsed.operationType ?? 'read'}${parsed.path ? ` · ${parsed.path}` : ''})`;
      }
      return parsed.error;
    }
  } catch {
    // Plain error message
  }
  return rawMessage || 'เกิดข้อผิดพลาดที่ไม่คาดคิดในการแสดงผล';
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: parseFriendlyError(error.message),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-red-200 rounded-lg p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div
                className="w-10 h-10 rounded-lg bg-red-50 text-red-700 flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h1 className="text-base font-semibold text-slate-900">
                  เกิดข้อผิดพลาดในการเชื่อมต่อหรือสิทธิ์การเข้าถึงข้อมูล
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {this.state.message}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  window.location.reload();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-md text-xs font-semibold bg-blue-950 text-white hover:bg-blue-900 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>โหลดหน้าใหม่</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
