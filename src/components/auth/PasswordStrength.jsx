import "./PasswordStrength.css";

export default function PasswordStrength({ password = "" }) {
  const validations = {
    length: password.length >= 8,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /\d/.test(password),
    special: /[!@#$%^&*(),.?":{}|<>_\-\\[\]/+=~`]/.test(password),
  };

  const score = Object.values(validations).filter(Boolean).length;

  function getStrength() {
    if (score <= 2) {
      return {
        text: "Fraca",
        className: "weak",
      };
    }

    if (score === 3 || score === 4) {
      return {
        text: "Boa",
        className: "medium",
      };
    }

    return {
      text: "Muito forte",
      className: "strong",
    };
  }

  const strength = getStrength();

  return (
    <div className="password-strength">
      <div className="strength-bar">
        <div
          className={`strength-fill ${strength.className}`}
          style={{
            width: `${(score / 5) * 100}%`,
          }}
        />
      </div>

      <span className={`strength-text ${strength.className}`}>
        {strength.text}
      </span>

      <ul className="strength-checklist">
        <li className={validations.length ? "ok" : ""}>
          {validations.length ? "✔" : "✖"} Pelo menos 8 caracteres
        </li>

        <li className={validations.uppercase ? "ok" : ""}>
          {validations.uppercase ? "✔" : "✖"} Uma letra maiúscula
        </li>

        <li className={validations.lowercase ? "ok" : ""}>
          {validations.lowercase ? "✔" : "✖"} Uma letra minúscula
        </li>

        <li className={validations.number ? "ok" : ""}>
          {validations.number ? "✔" : "✖"} Um número
        </li>

        <li className={validations.special ? "ok" : ""}>
          {validations.special ? "✔" : "✖"} Um caractere especial
        </li>
      </ul>
    </div>
  );
}
