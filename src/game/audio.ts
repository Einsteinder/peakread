export class OceanAudio {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private surf: AudioBufferSourceNode | null = null
  private rush: AudioBufferSourceNode | null = null
  private rushGain: GainNode | null = null
  enabled = true

  setEnabled(enabled: boolean) {
    this.enabled = enabled
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(enabled ? 0.24 : 0, this.ctx.currentTime, 0.035)
    }
  }

  async unlock() {
    if (!this.ctx) {
      const ctx = new AudioContext()
      const master = ctx.createGain()
      master.gain.value = this.enabled ? 0.24 : 0
      master.connect(ctx.destination)
      this.ctx = ctx
      this.master = master
      this.startSurf()
      this.startRush()
    }
    // Leaving the game can close the context while this is still pending.
    if (this.ctx.state === 'suspended') await this.ctx.resume().catch(() => {})
  }

  setRush(amount: number) {
    if (!this.rushGain || !this.ctx || !this.enabled) return
    this.rushGain.gain.setTargetAtTime(Math.max(0, Math.min(0.18, amount)), this.ctx.currentTime, 0.08)
  }

  paddle() {
    this.noiseBurst(0.09, 0.07, 900)
    this.thump(92, 0.07, 0.05)
  }

  dive() {
    this.noiseBurst(0.42, 0.11, 280)
    this.sweep(140, 42, 0.38, 0.08)
    this.thump(64, 0.16, 0.06)
  }

  pump() {
    this.noiseBurst(0.08, 0.055, 1100)
    this.thump(118, 0.06, 0.04)
  }

  whoosh() {
    this.sweep(280, 80, 0.32, 0.11)
    this.noiseBurst(0.22, 0.08, 1200)
  }

  carve() {
    this.noiseBurst(0.11, 0.045, 1600)
  }

  crash() {
    this.noiseBurst(0.55, 0.2, 420)
    this.noiseBurst(0.28, 0.12, 1400)
    this.sweep(150, 36, 0.46, 0.12)
  }

  chime() {
    this.blip(523, 0.14, 0.07, 'sine')
    this.blip(784, 0.2, 0.05, 'sine')
    this.blip(1046, 0.16, 0.025, 'triangle')
  }

  passChime() {
    this.blip(392, 0.16, 0.06, 'sine')
    this.blip(587, 0.22, 0.045, 'sine')
  }

  dispose() {
    this.surf?.stop()
    this.rush?.stop()
    void this.ctx?.close()
    this.ctx = null
    this.master = null
    this.surf = null
    this.rush = null
    this.rushGain = null
  }

  private startSurf() {
    if (!this.ctx || !this.master) return
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 3, this.ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let last = 0
    for (let i = 0; i < data.length; i += 1) {
      const white = Math.random() * 2 - 1
      last = (last + 0.018 * white) / 1.018
      data[i] = last * 3.4
    }
    const src = this.ctx.createBufferSource()
    src.buffer = buffer
    src.loop = true
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 620
    const gain = this.ctx.createGain()
    gain.gain.value = 0.46
    const lfo = this.ctx.createOscillator()
    const lfoGain = this.ctx.createGain()
    lfo.frequency.value = 0.07
    lfoGain.gain.value = 0.18
    lfo.connect(lfoGain)
    lfoGain.connect(gain.gain)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.master)
    src.start()
    lfo.start()
    this.surf = src
  }

  private startRush() {
    if (!this.ctx || !this.master) return
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1
    const src = this.ctx.createBufferSource()
    src.buffer = buffer
    src.loop = true
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 980
    filter.Q.value = 0.7
    const gain = this.ctx.createGain()
    gain.gain.value = 0
    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.master)
    src.start()
    this.rush = src
    this.rushGain = gain
  }

  private blip(freq: number, dur: number, gainValue: number, type: OscillatorType) {
    if (!this.ctx || !this.master || !this.enabled) return
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = type
    osc.frequency.value = freq
    gain.gain.value = gainValue
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur)
    osc.connect(gain)
    gain.connect(this.master)
    osc.start()
    osc.stop(this.ctx.currentTime + dur)
  }

  private thump(freq: number, dur: number, gainValue: number) {
    if (!this.ctx || !this.master || !this.enabled) return
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(48, this.ctx.currentTime + dur)
    gain.gain.value = gainValue
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur)
    osc.connect(gain)
    gain.connect(this.master)
    osc.start()
    osc.stop(this.ctx.currentTime + dur)
  }

  private sweep(from: number, to: number, dur: number, gainValue: number) {
    if (!this.ctx || !this.master || !this.enabled) return
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(from, this.ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), this.ctx.currentTime + dur)
    gain.gain.value = gainValue
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur)
    osc.connect(gain)
    gain.connect(this.master)
    osc.start()
    osc.stop(this.ctx.currentTime + dur)
  }

  private noiseBurst(dur: number, gainValue: number, cutoff: number) {
    if (!this.ctx || !this.master || !this.enabled) return
    const buffer = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1
    const src = this.ctx.createBufferSource()
    src.buffer = buffer
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = cutoff
    const gain = this.ctx.createGain()
    gain.gain.value = gainValue
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.master)
    src.start()
  }
}
