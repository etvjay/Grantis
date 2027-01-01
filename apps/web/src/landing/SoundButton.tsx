import { SpeakerHighIcon, SpeakerSlashIcon } from "@phosphor-icons/react";
import { useSoundOn } from "./feel";
import { play, setSound } from "./sound";

export function SoundButton() {
  const on = useSoundOn();
  return (
    <button
      type="button"
      className="lg-icon-btn"
      data-quiet
      aria-pressed={on}
      aria-label="Sound"
      title={on ? "Turn sound off" : "Turn sound on"}
      onClick={() => {
        setSound(!on);
        if (!on) window.setTimeout(() => play("soundOn"), 60);
      }}
    >
      {on ? (
        <SpeakerHighIcon size={17} aria-hidden="true" />
      ) : (
        <SpeakerSlashIcon size={17} aria-hidden="true" />
      )}
    </button>
  );
}
