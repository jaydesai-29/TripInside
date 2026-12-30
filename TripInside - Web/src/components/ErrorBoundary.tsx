import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "An unexpected rendering error occurred.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("TripInside boundary caught:", error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4 py-16">
        <div className="max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold text-[#0F1D2B]">
            Something went wrong
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#4B6075]">
            Your saved trips and PNRs are safe in browser storage. Reload to recover cleanly.
          </p>
          <p className="mt-2 truncate rounded-lg bg-[#F7F9FB] px-3 py-1.5 font-mono text-[11px] text-[#64748B]">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#0B6E99] px-5 text-xs font-semibold text-white hover:bg-[#085476]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reload TripInside
          </button>
        </div>
      </div>
    );
  }
}
