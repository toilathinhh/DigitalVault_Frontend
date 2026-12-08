import { Component } from 'react'

// Only the decorative subtree can fail; business content stays outside this boundary.
export default class SeasonalEffectBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? null : this.props.children }
}
