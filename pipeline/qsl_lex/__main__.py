"""Lets the command line run as ``python -m qsl_lex``."""

import sys

from qsl_lex.cli import main

if __name__ == "__main__":
    sys.exit(main())
