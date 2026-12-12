import { DrawScreen, Landing, LostScreen, RevealScreen } from "./screens";
import { useGame } from "./useGame";

export function App() {
  const game = useGame();

  if (game.phase.name === "draw") {
    return (
      <DrawScreen
        phase={game.phase}
        remaining={game.remaining}
        onStrokes={(strokes) => game.sendStrokes({ type: "strokes", strokes })}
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
        onReact={game.react}
        onComment={game.comment}
        onNext={game.next}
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
      onCountry={game.setPlayerCountry}
      onStart={game.start}
      onHome={game.goHome}
    />
  );
}
