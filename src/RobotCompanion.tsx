import type { RefObject } from "react";

export type RobotPhase = "entering" | "greeting" | "idle";

type RobotCompanionProps = {
  phase: RobotPhase;
  chatOpen: boolean;
  onActivate: () => void;
  buttonRef: RefObject<HTMLButtonElement | null>;
};

/* CODEVISUAL HAND-ONLY GREETING ROBOT
   The full-body pose and both arms are one static image. Only the separately
   extracted screen-left hand layer receives a small wrist rotation while the
   existing greeting bubble is active. */
export default function RobotCompanion({ phase, chatOpen, onActivate, buttonRef }: RobotCompanionProps) {
  const greetingClass = phase === "greeting" ? " is-greeting" : "";

  return (
    <div
      className={
        "cv-ai-robot-companion cv-ai-robot-static" + greetingClass +
        (chatOpen ? " is-chat-open" : "")
      }
      aria-hidden={chatOpen}
    >
      <div className="cv-ai-robot-art" aria-hidden="true">
        <img
          className="cv-ai-robot-static-image"
          src="/codevisual-robot-raised-static.webp"
          alt=""
          draggable={false}
          decoding="async"
        />
        <img
          className="cv-ai-robot-hand-overlay"
          src="/codevisual-robot-raised-hand.webp"
          alt=""
          draggable={false}
          decoding="async"
        />
      </div>
      <button
        ref={buttonRef}
        type="button"
        className="cv-ai-robot-hit-area"
        onClick={onActivate}
        aria-label="Open CODEVISUAL AI Tutor"
        aria-expanded={chatOpen}
        aria-haspopup="dialog"
        aria-controls="cv-global-ai-dialog"
        tabIndex={chatOpen ? -1 : 0}
      >
        <span className="cv-ai-robot-sr-only">Open CODEVISUAL AI Tutor chat</span>
      </button>
    </div>
  );
}