# Guía de Configuración de Red Local (Sin Internet)

## Topología recomendada
- **PC Servidor Windows**: conectado por cable **Ethernet** al router principal.
- **Teléfonos y Tablets Android**: conectados por **Wi-Fi** al mismo router o punto de acceso en modo puente.
- **Smart TV / Android TV**: por Ethernet o Wi-Fi en la misma subred (`192.168.1.0/24`).

## Reglas críticas del router
1. **Asignar IP estática (DHCP Reservation)** al PC servidor (por ejemplo `192.168.1.100`).
2. **Desactivar "AP Isolation" / "Aislamiento de clientes Wi-Fi"**: si está activo, los teléfonos Wi-Fi no podrán comunicarse con el servidor Ethernet ni entre sí.
3. **No abrir puertos hacia Internet (WAN)**: ZY TALK LOCAL no utiliza UPnP ni port-forwarding externo.
4. **Funcionamiento con cable WAN desconectado**: el servidor DNS local, Coturn LAN y LiveKit operan usando la IP directa y descubrimiento mDNS (`_zytalk._tcp.local`).
