# Example collections

Each folder here is a Gostman workspace: plain YAML files you can open in the desktop app with **Open folder**, or run from the command line. Most of them call public test APIs, so they work without an account or a key of your own; the OAuth 2 one runs against the local mock server only.

| Folder | What it shows |
| --- | --- |
| [`todo-api`](todo-api) | Folder headers, two environments, chaining one response into the next request, assertions that compare against variables, a saved example on every request for the mock server, a data file, and a flow that retries, loops over a list and fails with its own message. Calls [JSONPlaceholder](https://jsonplaceholder.typicode.com), or the mock with the `Mock` environment. |
| [`auth-and-secrets`](auth-and-secrets) | Auth set once on a folder and inherited by its requests, a request with its own auth, a request that expects a 401, secrets passed at run time instead of stored in the files, and a post-response script that fails the run when a secret is missing. Calls [httpbin](https://httpbin.org). |
| [`oauth2-client-credentials`](oauth2-client-credentials) | OAuth 2.0 with the client credentials grant, set once on a folder and inherited by its requests: Gostman fetches a token, keeps it and sends it as a Bearer token, and the client secret is passed at run time. The mock server plays both the token endpoint and the API, so it works offline: it answers 401 until a request carries the token. The token and the secret are test values. |

## Run them

Install the command line first (see [Getting started](../docs/getting-started.md#install-the-command-line)), then from the root of this repository:

```bash
gostman run examples/todo-api --env Public
gostman run examples/todo-api --env Public --data examples/todo-api/todos.csv --only "Todos/Create a todo"
gostman flow run "Check todos" --workspace examples/todo-api --env Public
gostman mock examples/todo-api --port 4010
gostman run examples/todo-api --env Mock    # in a second terminal, while the mock runs

API_TOKEN=any-token PASSWORD=any-password \
  gostman run examples/auth-and-secrets --env Public --var-from-env API_TOKEN --var-from-env PASSWORD

gostman mock examples/oauth2-client-credentials --port 4011
CLIENT_SECRET=any-secret gostman run examples/oauth2-client-credentials --env Mock --var-from-env CLIENT_SECRET    # in a second terminal, while the mock runs
```

On Windows PowerShell, set the variables first with `$env:API_TOKEN = "any-token"`, `$env:PASSWORD = "any-password"` and `$env:CLIENT_SECRET = "any-secret"`.

The OAuth 2 example uses port 4011, so it can run next to the `todo-api` mock on 4010. The client secret and the access token in it are made-up test values: the mock accepts any secret, and `mock-access-token-4011` only opens the mock. In the mock's log you see one call to `/oauth/token` made by Gostman to sign in, however many requests use the token, and one more from the **Token endpoint (mock only)** request itself, which the run sends as well. The mock lists **Orders without a token** as a conflict at start, because it has the same method and path as **List orders**; both are answered by the same route. **List orders** gets 200 from the rule in `.gostman/mock.yaml` (the **Rules** tab of the mock server) and the request without a token gets the saved 401. Remove the rule, or change the token in it, and **List orders** fails with 401. The mock does not check the client secret.

## Open them in the app

1. In the desktop app, choose the storage button in the header, then **Open folder**, and pick `examples/todo-api`.
2. The folder opens restricted because you did not create it. Open the same menu and choose **Trust this folder** to allow its scripts.
3. Pick **Public** in the environment picker and send **List todos**, then **Get one todo**.

For `oauth2-client-credentials`, open the folder, pick **Mock**, start the mock server on port 4011 from **Mock server**, then open the **orders** folder, choose its **Auth** tab and press **Get token** to see the token panel. The secret is `{{CLIENT_SECRET}}`: add a variable with that name and any value to the **Mock** environment for the session, and do not save it into the files.

The [tutorial](../docs/tutorial-first-collection.md) builds `todo-api` from scratch and explains each part.

## Layout

```
todo-api/
  gostman.yaml              marks the folder as a workspace
  environments/Public.yaml  variables for the Public environment
  environments/Mock.yaml    the same variables, with baseUrl on the mock server
  Todos/folder.yaml         folder settings: headers, auth, variables
  Todos/List todos.yaml     one file per request
  todos.csv                 a data file for gostman run --data
  flows/check-todos.yaml    a flow: list, open the first three, create one

oauth2-client-credentials/
  gostman.yaml                         marks the folder as a workspace
  environments/mock.yaml               baseUrl on the mock server (port 4011) and the clientId
  token-endpoint-mock-only.yaml        gives the mock its /oauth/token route; a real provider has its own
  orders/folder.yaml                   OAuth 2.0 client credentials, set once for the folder
  orders/list-orders.yaml              inherits the sign-in and expects 200
  orders/orders-without-a-token.yaml   sends no auth and expects 401
  .gostman/mock.yaml                   the rule that answers 200 only when the token is sent
  .gitignore                           keeps run history and local secrets out of Git
```

The folder layout is described in [Folders, mock server and capture](../docs/workspaces-and-mock.md).
