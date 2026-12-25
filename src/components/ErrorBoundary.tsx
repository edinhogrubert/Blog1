import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Ocorreu uma falha inesperada na interface.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FBF9F5] text-[#1C1917] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#DFD9CE] p-8">
            <p className="text-xs uppercase tracking-widest text-[#9A3412] font-semibold mb-2">
              Aviso Técnico do Portal
            </p>
            <h1 className="text-2xl font-display font-semibold mb-3">
              Não foi possível concluir a operação
            </h1>
            <p className="text-sm text-[#57534E] leading-relaxed mb-6">
              {this.state.message.startsWith('{')
                ? 'Erro de permissão ou validação ao acessar os dados em tempo real. Verifique seu perfil de acesso ou tente recarregar.'
                : this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-[#15803D] text-white text-sm font-medium hover:bg-[#166534] transition-colors cursor-pointer"
            >
              Recarregar Portal
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
