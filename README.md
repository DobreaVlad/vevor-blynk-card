# Vevor Blynk Card

A Home Assistant Lovelace custom card for controlling a Vevor heater through Blynk and displaying indoor/outside temperature graphs.

It also provides a separate `custom:vevor-fuel-burner-card` for power, current fuel consumption, fuel remaining, combustion temperature, and speed. All five entities are selectable in the card editor. The original Vevor Blynk card is also available as `custom:thermostat-card`; its old type remains supported for existing dashboards.

## Features

- Main temperature and target temperature controls
- Auto/manual mode selector
- Manual heater On/Off toggle
- Vevor speed controls
- Indoor and outside temperature graphs
- Selectable graph entities, colors, interval, and gradient strength
- Compatible with older browsers when used through the native iPad app fallback

## Installation

### Manual

Copy [`custom_cards/vevor-blynk-card.js`](./custom_cards/vevor-blynk-card.js) to your Home Assistant `config/www/community/vevor-blynk/` directory, then add this Lovelace resource:

```yaml
url: /local/community/vevor-blynk/vevor-blynk-card.js
type: module
```

### Card configuration

```yaml
type: custom:vevor-blynk-card
name: Vevor Blynk
main_temperature: sensor.blynk_device_temperature
thermostat: number.vevor_target_temperature
speed: number.vevor_heater_level
heater: switch.vevor_heater_power
mode: input_select.vevor_control_mode
graph_entity: sensor.blynk_device_temperature
outside_graph_entity: weather.example
graph_hours: 6
graph_gradient_strength: 0.7
```

The card editor provides entity selectors, color pickers, graph interval, and gradient strength controls.

## License

MIT
