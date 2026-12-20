"use client";
import dynamic from "next/dynamic";

//Preventing the SSR for Game ocmponent, and Avoid local storage cause errors
const GameClient = dynamic(() => import("./Game"), {
  ssr: false,
  loading: () => <p role="status" className="loading">載入中…</p>,
});

export default GameClient;
