# Duet 3D Card
## Home Asssistant card for duet 3D printers (via duet integration)
This card has been taken from https://github.com/dangreco/threedy and has been made compatible with the duet integration. Most of the work has not been done by me.

![Featured](https://github.com/repier37/ha-duet-card/raw/master/screenshots/active.png)

# Table of Contents
- [Features](#features)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Config](#config)
- [Example Config](#example-config)
- [Languages](#languages)
- [Custom Theming](#custom-theming)
- [Limitations](#limitations)
- [Screenshots](#screenshots)
  - [Active Print](#active-print)
  - [Idle](#idle)
  - [Printer Offline](#printer-offline)
  - [Show/Hide Animation](#showhide-animation)

## Features
---

- Live animation of 3D printer (new `CoreXY` view driven by the real X/Y/Z position)
- Pause / resume / cancel buttons (hass-Duet3D >= 0.2.0)
- Optional 3D digital twin of the part being printed (`twin_3d: true`, hass-Duet3D >= 0.3.0)
- File thumbnail, current/total layer, file name, target temperatures
- A label and a colour for every RRF state, "offline" instead of a crash
- Labels in the language of the Home Assistant user (English, French, Czech)
- Live camera view
- Current states of various duet sensors
- Tap to show/hide when printer is idle
- Power button for a switch entity
- Light button for a switch entity
- Adjustable 3D printer graphic scale
- Themes


## Prerequisites
---
- [Duet](https://www.duet3d.com/)- 3d printer with duet card
- [Home Assistant](https://www.home-assistant.io/) instance
- Home Assistant [Duet integration](https://github.com/Lyr3x/hass-Duet3D)


## Installation
---
1. [![image](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=repier37&repository=ha-duet-card&category=lovelace)
2. Click the Install Button on the highlighted Card titled _duet_

## Config
---
![graphical](https://github.com/repier37/ha-duet-card/raw/master/screenshots/graphical.png)

## Example Config
---

```yaml
# required
type: 'custom:duet-card'
base_entity: 'sensor.dbot'
name: 'DBot'
printer_type: CoreXY        # I3, Cantilever or CoreXY
monitored:
  - Status
  - ETA
  - Elapsed
  - Remaining
  - Layer                   # needs hass-Duet3D >= 0.2.0
  - File
  - Hotend
  - Bed
# optionals
show_thumbnail: true        # camera.<name>_thumbnail next to the %
show_actions: true          # button.<name>_pause / _resume / _cancel
twin_3d: false              # 3D view: printed part, current layer, nozzle (hass-Duet3D >= 0.3.0)
twin_height: 320            # height of the 3D view (px)
filament_color: '#e9e4d8'   # colour of the part (2D and 3D), default natural PLA
bed_color: '#b8925a'        # colour of the print sheet, default textured PEI
printer_config:             # CoreXY and 3D view, if the axis limits are not reported
  x: 300
  y: 300
  z: 300
theme: 'Default'
font: 'Roboto'
scale: 1.0
round: false 
always_show: true
```

## Languages
---
The card uses the language selected in the Home Assistant user profile. English is used when the language is not translated yet.

To add a language, copy `src/Translations/en.ts`, translate the values and add it to the list in `src/Translations/index.ts`.

## Custom Theming
---

Custom theming can be accomplished using [lovelace-card-mod](https://github.com/thomasloven/lovelace-card-mod#mod-card)'s ```mod-card```.
Some styles may require the css keyword ``` !important``` to override the inline style.
Example usage as follows:

```yaml
type: 'custom:mod-card'
style: |
  duet-card > div {
    box-shadow: none !important;
  }
card:
  type: 'custom:duet-card'
    .
    .
    .
    <card config>
```
## Limitations
For the moment only the first tool of your printer can be displayed

## Thank you !!
If you found this useful you can thank me via donation :
[![Donate](https://img.shields.io/badge/Donate-PayPal-green.svg)](https://www.paypal.com/donate?hosted_button_id=GR74XEN538Y7L)

## Screenshots
---

### Active Print

![Active](https://github.com/repier37/ha-duet-card/raw/master/screenshots/active.png)

### Idle

![Idle](https://github.com/repier37/ha-duet-card/raw/master/screenshots/idle.png)

### Printer Offline

![Offline](https://github.com/repier37/ha-duet-card/raw/master/screenshots/offline.png)

### Show/Hide Animation

![ShowHide](https://media.giphy.com/media/14VgtFSulJkOaRiZFo/giphy.gif)



