class ApplicationError(Exception):
    default_message = 'Operation failed'
    default_code = 'application_error'

    def __init__(self, message: str | None = None, code: str | None = None) -> None:
        self.message = message or self.default_message
        self.code = code or self.default_code
        super().__init__(self.message)
