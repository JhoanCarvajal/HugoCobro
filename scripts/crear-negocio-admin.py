#!/usr/bin/env python3
"""
Crea un negocio + admin en HugoCobro (PRODUCCIÓN) de forma interactiva.

Envuelve el comando:
    node scripts/superadmin.mjs crear-negocio-admin <negocio> <email> <clave> <nombre> <apellido>

Uso (exporta antes la ruta de tu llave de servicio):
    export GOOGLE_APPLICATION_CREDENTIALS="/ruta/a/tu/llave-servicio.json"
    python3 scripts/crear-negocio-admin.py
"""
import getpass
import os
import subprocess
import sys
from pathlib import Path

# ── Configuración ───────────────────────────────────────────────────────────
# La ruta de la llave de servicio se toma de GOOGLE_APPLICATION_CREDENTIALS
# (no se versiona ninguna ruta personal en el repo). Expórtala una vez en tu
# shell (p. ej. ~/.zshrc):
#   export GOOGLE_APPLICATION_CREDENTIALS="/ruta/a/tu/llave-servicio.json"
RUTA_LLAVE = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", "").strip()
PROYECTO = os.environ.get("GCLOUD_PROJECT", "hugocobro-42dce")
# ────────────────────────────────────────────────────────────────────────────

RAIZ_REPO = Path(__file__).resolve().parent.parent
SCRIPT_NODE = RAIZ_REPO / "scripts" / "superadmin.mjs"


def pedir(mensaje):
    """Pide un texto no vacío."""
    while True:
        valor = input(mensaje).strip()
        if valor:
            return valor
        print("  ⚠️  No puede estar vacío.")


def pedir_correo():
    """Pide el correo y su confirmación; valida formato básico y coincidencia."""
    while True:
        correo = input("Correo del admin: ").strip()
        if "@" not in correo or "." not in correo.split("@")[-1]:
            print("  ⚠️  Correo no válido.")
            continue
        correo2 = input("Confirmar correo: ").strip()
        if correo != correo2:
            print("  ⚠️  Los correos no coinciden. Intenta de nuevo.\n")
            continue
        return correo


def pedir_clave():
    """Pide la contraseña (oculta) y su confirmación; mínimo 6 (requisito de Firebase)."""
    while True:
        clave = getpass.getpass("Contraseña del admin (mín. 6): ")
        if len(clave) < 6:
            print("  ⚠️  Mínimo 6 caracteres (requisito de Firebase).")
            continue
        clave2 = getpass.getpass("Confirmar contraseña: ")
        if clave != clave2:
            print("  ⚠️  Las contraseñas no coinciden. Intenta de nuevo.\n")
            continue
        return clave


def main():
    print("=== Crear negocio + admin en HugoCobro (PRODUCCIÓN) ===\n")

    # Verificaciones previas
    if not RUTA_LLAVE:
        sys.exit(
            "❌ Falta la ruta de la llave de servicio.\n"
            "   Exporta GOOGLE_APPLICATION_CREDENTIALS con la ruta de tu llave, por ejemplo:\n"
            '   export GOOGLE_APPLICATION_CREDENTIALS="/ruta/a/tu/llave-servicio.json"'
        )
    if not Path(RUTA_LLAVE).is_file():
        sys.exit(f"❌ No se encontró la llave de servicio en:\n   {RUTA_LLAVE}")
    if not SCRIPT_NODE.is_file():
        sys.exit(f"❌ No se encontró el script node en:\n   {SCRIPT_NODE}")

    # Datos del negocio y del admin
    negocio = pedir("Nombre del negocio: ")
    correo = pedir_correo()
    clave = pedir_clave()
    nombre = pedir("Nombre del admin: ")
    apellido = pedir("Apellido del admin: ")

    # Resumen (sin mostrar la contraseña) + confirmación
    print("\n── Resumen ──")
    print(f"  Proyecto  : {PROYECTO} (PRODUCCIÓN)")
    print(f"  Negocio   : {negocio}")
    print(f"  Admin     : {nombre} {apellido} <{correo}>")
    print(f"  Contraseña: (oculta, {len(clave)} caracteres)")
    confirmar = input("\n¿Crear en PRODUCCIÓN? Escribe 'si' para continuar: ").strip().lower()
    if confirmar not in ("si", "sí", "s"):
        sys.exit("Cancelado. No se creó nada.")

    # Ejecutar el comando node con las credenciales por entorno
    entorno = os.environ.copy()
    entorno["GOOGLE_APPLICATION_CREDENTIALS"] = RUTA_LLAVE
    entorno["GCLOUD_PROJECT"] = PROYECTO

    cmd = [
        "node", str(SCRIPT_NODE), "crear-negocio-admin",
        negocio, correo, clave, nombre, apellido,
    ]
    print("\n▶️  Ejecutando...\n")
    # Se pasa como lista (sin shell): la contraseña NO queda en el historial del shell.
    resultado = subprocess.run(cmd, env=entorno, cwd=str(RAIZ_REPO))
    sys.exit(resultado.returncode)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit("\nCancelado.")
