import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Props = { value: string; onChange: (value: string) => void; placeholder: string; delay?: number };

/** A search box that tells its owner 250 ms after typing stops (R-TBL-01). */
export function SearchBox({ value, onChange, placeholder, delay = 250 }: Props) {
  const [text, setText] = useState(value);
  const [lastValue, setLastValue] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(onChange);

  // Follow outside changes (back button, a cleared filter).
  if (value !== lastValue) {
    setLastValue(value);
    setText(value);
  }
  useEffect(() => {
    latest.current = onChange;
  }, [onChange]);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  return (
    <label className="search">
      <Search size={16} aria-hidden="true" />
      <span className="visually-hidden">{placeholder}</span>
      <input
        type="search"
        value={text}
        placeholder={placeholder}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => latest.current(next.trim()), delay);
        }}
      />
    </label>
  );
}
