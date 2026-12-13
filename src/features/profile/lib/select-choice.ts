/**
 * Radix Select inside a <form> reports '' when the form resets (its hidden native select).
 * Nobody can pick an empty option, so '' is never the user's choice: taking it emptied the
 * timezone and marked an untouched profile form as unsaved (plan 91, block 1.5).
 */
export function ignoreEmptyChoice(onChange: (value: string) => void): (value: string) => void {
  return (value) => {
    if (value) onChange(value);
  };
}
