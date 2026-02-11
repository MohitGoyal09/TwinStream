(.venv) PS D:\code\TwinStream\backend> flask run --host=0.0.0.0 --port=5000
Traceback (most recent call last):
  File "<frozen runpy>", line 198, in _run_module_as_main
  File "<frozen runpy>", line 88, in _run_code
  File "D:\code\TwinStream\backend\.venv\Scripts\flask.exe\__main__.py", line 10, in <module>
  File "D:\code\TwinStream\backend\.venv\Lib\site-packages\flask\cli.py", line 1131, in main
    cli.main()
  File "D:\code\TwinStream\backend\.venv\Lib\site-packages\click\core.py", line 1406, in main
    rv = self.invoke(ctx)
         ^^^^^^^^^^^^^^^^
  File "D:\code\TwinStream\backend\.venv\Lib\site-packages\click\core.py", line 1873, in invoke
    return _process_result(sub_ctx.command.invoke(sub_ctx))
                           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  File "D:\code\TwinStream\backend\.venv\Lib\site-packages\click\core.py", line 1269, in invoke
    return ctx.invoke(self.callback, **ctx.params)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  File "D:\code\TwinStream\backend\.venv\Lib\site-packages\click\core.py", line 824, in invoke
    return callback(*args, **kwargs)
           ^^^^^^^^^^^^^^^^^^^^^^^^^
  File "D:\code\TwinStream\backend\.venv\Lib\site-packages\click\decorators.py", line 93, in new_func
    return ctx.invoke(f, obj, *args, **kwargs)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  File "D:\code\TwinStream\backend\.venv\Lib\site-packages\click\core.py", line 824, in invoke
    return callback(*args, **kwargs)
           ^^^^^^^^^^^^^^^^^^^^^^^^^
  File "D:\code\TwinStream\backend\.venv\Lib\site-packages\flask\cli.py", line 979, in run_command
    raise e from None
  File "D:\code\TwinStream\backend\.venv\Lib\site-packages\flask\cli.py", line 963, in run_command
    app: WSGIApplication = info.load_app()  # pyright: ignore
                           ^^^^^^^^^^^^^^^
  File "D:\code\TwinStream\backend\.venv\Lib\site-packages\flask\cli.py", line 353, in load_app
    app = locate_app(import_name, None, raise_if_not_found=False)
          ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  File "D:\code\TwinStream\backend\.venv\Lib\site-packages\flask\cli.py", line 245, in locate_app
    __import__(module_name)
SyntaxError: source code string cannot contain null bytes
(.venv) PS D:\code\TwinStream\backend> 