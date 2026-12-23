import { SimulationLab } from '../game-ui/SimulationLab';

export function SimulationPage({ hidden }: { hidden: boolean }) {
  return <div hidden={hidden} className="routed-page"><SimulationLab active={!hidden} /></div>;
}
