import WelcomePanel from "../layout/WelcomePanel";
import joinBackground from "../../assets/join-background.png";
import "./AuthFlowLayout.css";

export default function AuthFlowLayout({ title, intro, children }) {
  return (
    <main className="auth-flow">
      <WelcomePanel />
      <section className="auth-flow__content">
        <img className="auth-flow__background" src={joinBackground} alt="" />
        <div className="auth-flow__inner">
          <h1>{title}</h1>
          {intro && <p className="auth-flow__intro">{intro}</p>}
          {children}
        </div>
      </section>
    </main>
  );
}
