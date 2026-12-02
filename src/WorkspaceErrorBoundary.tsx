import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = {
  children: ReactNode;
};

type State = {
  hasError: boolean;
  message: string;
};

export default class WorkspaceErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: ""
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || "An unexpected workspace error occurred."
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[CODEVISUAL] Workspace rendering error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <section className="cv-workspace-error" role="alert">
          <div className="cv-workspace-error-icon" aria-hidden="true">!</div>
          <p className="cv-workspace-error-eyebrow">WORKSPACE RECOVERY</p>
          <h2>This workspace encountered a problem</h2>
          <p>
            The rest of CODEVISUAL is protected. You can reload the application
            and return to your workspace.
          </p>
          <details>
            <summary>Technical error details</summary>
            <pre>{this.state.message}</pre>
          </details>
          <button
            type="button"
            onClick={() => window.location.reload()}
          >
            Reload CODEVISUAL
          </button>
        </section>
      );
    }

    return this.props.children;
  }
}