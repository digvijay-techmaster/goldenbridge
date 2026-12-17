"""Our own error types. main.py turns each one into a clear HTTP answer."""


class NotFound(Exception):
    """Something the user asked for does not exist."""


class IllegalState(Exception):
    """The action is not allowed while the case is in its current state."""


class Forbidden(Exception):
    """The secret token or link is not valid."""
