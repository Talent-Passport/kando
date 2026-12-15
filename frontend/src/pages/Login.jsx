import "./Login.css";
import WelcomePanel from "../components/layout/WelcomePanel";
import JoinForm from "../components/layout/JoinForm";
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import joinBackground from "../assets/join-background.png";

export default function Login() {
  const location = useLocation();

  useEffect(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("user_id");
  }, []);

  return (
    <div className="login">
      <WelcomePanel />
      <section className="login__form">
        <img
          className="login__form-background"
          src={joinBackground}
          alt=""
        />
        <p className="login__title">Entrar</p>
        <JoinForm
          pathTo="/signup"
          accountText="Não tem conta?"
          linkText="Cadastre-se"
          buttonText="Entrar"
          formType="login"
          notice={location.state?.notice}
        />
      </section>
    </div>
  );
}
