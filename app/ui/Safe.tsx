// A safety net: if one section fails while it is being drawn, React removes it. This says so, and
// leaves the other sections working.
import {Component, type ReactNode} from 'react';
export class Safe extends Component<{part: string; children: ReactNode}, {failed: boolean}> {
  state = {failed: false};
  static getDerivedStateFromError() {
    return {failed: true};
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="failed" role="alert">
        <p>
          <b>{this.props.part} stopped working.</b> Your visits are safe on this phone.
        </p>
        <button onClick={() => location.reload()}>Reload the app</button>
      </div>
    );
  }
}
