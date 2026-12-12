import { Component, type ReactNode } from 'react';

/** Se quello che c'è dentro si rompe (per esempio una scena 3D senza WebGL), mostra l'alternativa. */
export class Ripiego extends Component<{ alternativa: ReactNode; children: ReactNode }, { rotto: boolean }> {
  state = { rotto: false };

  static getDerivedStateFromError() {
    return { rotto: true };
  }

  render() {
    return this.state.rotto ? this.props.alternativa : this.props.children;
  }
}
