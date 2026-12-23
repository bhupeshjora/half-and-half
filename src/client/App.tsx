import { useEffect } from "react";
import { AccountPanel } from "./AccountPanel";
import { AccountProvider } from "./account";
import { DrawScreen, InviteScreen, Landing, LostScreen, RevealScreen } from "./screens";
import { useGame } from "./useGame";

export function App() {
  return (
    <AccountProvider>
      <GameApp />
      <AccountPanel />
    </AccountProvider>
  );
}

function GameApp() {
  const game = useGame();

  useEffect(() => {
    document.body.classList.toggle("hh-playing", game.phase.name !== "landing");
    return () => document.body.classList.remove("hh-playing");
  }, [game.phase.name]);

  if (game.phase.name === "draw") {
    return (
      <DrawScreen
        phase={game.phase}
        remaining={game.remaining}
        onStrokes={(strokes) => game.sendStrokes(strokes)}
        onDone={game.finish}
        onHome={game.goHome}
      />
    );
  }
  if (game.phase.name === "reveal") {
    return (
      <RevealScreen
        reveal={game.phase.reveal}
        reactions={game.phase.reactions}
        comments={game.phase.comments}
        sent={game.phase.sent}
        partnerLeft={game.phase.partnerLeft}
        rematch={game.phase.rematch}
        onReact={game.react}
        onComment={game.comment}
        onRematch={game.askRematch}
        onNext={game.next}
        onHome={game.goHome}
        send={game.send}
        subscribe={game.subscribe}
      />
    );
  }
  if (game.phase.name === "invite") {
    return (
      <InviteScreen
        code={game.phase.code}
        secretSanta={game.phase.secretSanta === true}
        onCancel={game.goHome}
        onHome={game.goHome}
      />
    );
  }
  if (game.phase.name === "lost") {
    return <LostScreen onHome={game.goHome} />;
  }
  return (
    <Landing
      online={game.online}
      country={game.country}
      notice={game.notice}
      onStart={game.start}
      onFriend={game.hostFriend}
      onJoin={game.joinFriend}
      onHome={game.goHome}
    />
  );
}
