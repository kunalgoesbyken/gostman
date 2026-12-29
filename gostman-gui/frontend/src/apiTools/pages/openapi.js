import { OPENAPI_3_LIST } from "../openapiVersions.js"
import { SITE_HOST } from "../../lib/siteLinks.js"

const EXAMPLE_SPEC = `openapi: 3.1.0
info:
  title: Shelter API
  version: 1.4.0
  description: Find pets to adopt, look up shelters and book a visit. This is a sample spec.
servers:
  - url: https://api.shelter.example/v1
    description: Production
tags:
  - name: pets
    description: Pets that can be adopted
  - name: shelters
    description: Places that house the pets
  - name: visits
    description: Booking a visit to meet a pet
paths:
  /pets:
    get:
      tags: [pets]
      summary: List pets
      operationId: listPets
      parameters:
        - name: status
          in: query
          description: Only return pets with this status
          schema:
            $ref: '#/components/schemas/PetStatus'
        - name: limit
          in: query
          schema:
            type: integer
            minimum: 1
            maximum: 100
      responses:
        '200':
          description: A page of pets
          content:
            application/json:
              schema:
                type: array
                items:
                  $ref: '#/components/schemas/Pet'
    post:
      tags: [pets]
      summary: Add a pet
      operationId: createPet
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/NewPet'
            example:
              name: Biscuit
              species: dog
              shelterId: 12
      responses:
        '201':
          description: The pet was added
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Pet'
        '422':
          $ref: '#/components/responses/Invalid'
  /pets/{petId}:
    parameters:
      - $ref: '#/components/parameters/PetId'
    get:
      tags: [pets]
      summary: Get one pet
      operationId: getPet
      parameters:
        - name: X-Request-Id
          in: header
          schema:
            type: string
            format: uuid
      responses:
        '200':
          description: The pet
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Pet'
        '404':
          $ref: '#/components/responses/NotFound'
    put:
      tags: [pets]
      summary: Replace a pet
      operationId: replacePet
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/NewPet'
      responses:
        '200':
          description: The updated pet
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Pet'
        '404':
          $ref: '#/components/responses/NotFound'
    delete:
      tags: [pets]
      summary: Remove a pet
      description: Use PUT with a status of adopted instead. This operation will be removed.
      operationId: deletePet
      deprecated: true
      responses:
        '204':
          description: The pet was removed
        '404':
          $ref: '#/components/responses/NotFound'
  /shelters:
    get:
      tags: [shelters]
      summary: List shelters
      operationId: listShelters
      parameters:
        - name: city
          in: query
          schema:
            type: string
      responses:
        '200':
          description: Matching shelters
          content:
            application/json:
              schema:
                type: array
                items:
                  $ref: '#/components/schemas/Shelter'
  /shelters/{shelterId}:
    get:
      tags: [shelters]
      summary: Get one shelter
      operationId: getShelter
      parameters:
        - name: shelterId
          in: path
          required: true
          schema:
            type: integer
      responses:
        '200':
          description: The shelter
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Shelter'
        '404':
          $ref: '#/components/responses/NotFound'
  /shelters/{shelterId}/visits:
    post:
      tags: [visits]
      summary: Book a visit
      operationId: bookVisit
      parameters:
        - name: shelterId
          in: path
          required: true
          schema:
            type: integer
        - name: Idempotency-Key
          in: header
          required: true
          schema:
            type: string
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/NewVisit'
            example:
              petId: 41
              visitor: Sam Rivera
              at: '2027-01-15T10:30:00Z'
      responses:
        '201':
          description: The visit was booked
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Visit'
        '422':
          $ref: '#/components/responses/Invalid'
  /visits/{visitId}:
    parameters:
      - name: visitId
        in: path
        required: true
        schema:
          type: string
    get:
      tags: [visits]
      summary: Get a visit
      operationId: getVisit
      responses:
        '200':
          description: The visit
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Visit'
        '404':
          $ref: '#/components/responses/NotFound'
    delete:
      tags: [visits]
      summary: Cancel a visit
      operationId: cancelVisit
      responses:
        '204':
          description: The visit was cancelled
        '404':
          $ref: '#/components/responses/NotFound'
components:
  parameters:
    PetId:
      name: petId
      in: path
      required: true
      description: The pet's id
      schema:
        type: integer
        format: int64
  responses:
    NotFound:
      description: Nothing exists with that id
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/Error'
    Invalid:
      description: The body failed validation
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/Error'
  schemas:
    PetStatus:
      type: string
      enum: [available, pending, adopted]
    NewPet:
      type: object
      required: [name, species, shelterId]
      properties:
        name:
          type: string
        species:
          type: string
          enum: [dog, cat, rabbit]
        shelterId:
          type: integer
        tags:
          type: array
          items:
            type: string
    Pet:
      allOf:
        - $ref: '#/components/schemas/NewPet'
        - type: object
          required: [id, status]
          properties:
            id:
              type: integer
              format: int64
            status:
              $ref: '#/components/schemas/PetStatus'
            category:
              $ref: '#/components/schemas/Category'
    Category:
      type: object
      properties:
        name:
          type: string
        parent:
          $ref: '#/components/schemas/Category'
    Address:
      type: object
      properties:
        street:
          type: string
        city:
          type: string
        country:
          type: string
    Shelter:
      type: object
      required: [id, name]
      properties:
        id:
          type: integer
        name:
          type: string
        address:
          $ref: '#/components/schemas/Address'
    NewVisit:
      type: object
      required: [petId, visitor, at]
      properties:
        petId:
          type: integer
        visitor:
          type: string
        at:
          type: string
          format: date-time
    Visit:
      allOf:
        - $ref: '#/components/schemas/NewVisit'
        - type: object
          properties:
            id:
              type: string
    Error:
      type: object
      required: [message]
      properties:
        message:
          type: string
        field:
          type: string
`

const privacySection = {
  heading: "Where your spec goes",
  paragraphs: [
    "Reading and showing the spec happens in your browser. When you paste text or open a file, nothing is uploaded: the page parses the YAML or JSON itself and draws the result.",
    `Load from address first asks your browser to fetch the file. Many hosts do not allow that from another site. When the browser is blocked, Gostman's stateless function on ${SITE_HOST} fetches the address for you and returns the text, and the page tells you when that happened. Nothing is stored.`,
    "Open in Gostman turns the operations into requests. For a pasted or opened spec, that conversion runs on Gostman's Go engine as a stateless function, which can also fetch external references the spec points to (up to 10 documents). For a spec you loaded from an address, the button opens the Gostman web app with that address, and the web app loads it from there.",
  ],
}

const limitsSection = {
  heading: "Limits",
  items: [
    "Specs over 10 MB are refused.",
    "The list shows the first 10,000 operations and draws 100 at a time. Use the search box to narrow it down.",
    "A schema tree stops after 8 levels or 400 fields and says so. A reference that leads back to a schema already being shown is marked circular, so recursive schemas do not run forever.",
    "References that start with # are followed. References to other files or addresses are shown as they are, not loaded.",
  ],
}

const page = {
  path: "tools/openapi-viewer",
  tool: "openapi",
  props: { example: EXAMPLE_SPEC },
  title: "OpenAPI Viewer: View Swagger and OpenAPI YAML Online | Gostman",
  description: `Paste or open an OpenAPI ${OPENAPI_3_LIST} or Swagger 2.0 file and browse its operations, parameters and schemas. Free, no sign-up, and every request opens in Gostman.`,
  heading: "OpenAPI viewer: read a spec without setting up a docs site",
  blurb: "Browse an OpenAPI or Swagger spec, copy a call as curl and open it in Gostman.",
  intro: `Paste a YAML or JSON spec, open a file or load one from an address. You get the operations grouped by tag, with parameters, request bodies and responses. It reads OpenAPI ${OPENAPI_3_LIST} and Swagger 2.0, and a sample spec is loaded so you can see how it works.`,
  sections: [
    {
      heading: "How to use it",
      steps: [
        { title: "Add your spec.", text: "Paste YAML or JSON, open or drop a file, or type an https address and press Load from address." },
        { title: "Find an operation.", text: "Operations are grouped by tag. Type in the search box to filter by path, method, summary, operation id or tag, then click one to open it." },
        { title: "Read it or copy it.", text: "Each operation lists its parameters, request body and responses. Copy as curl builds a command with the first server, your path placeholders and an example body when the spec has one." },
        { title: "Send it for real.", text: "Open in Gostman turns the spec into saved requests in the web app, where you can fill in values and send them." },
      ],
    },
    {
      heading: "What the viewer shows",
      items: [
        "The title, version, description and servers. For Swagger 2.0 the servers are built from schemes, host and basePath.",
        "Every operation with its method, path, summary and a deprecated mark. Path-level parameters are merged with the operation's own, and an operation parameter replaces a path-level one with the same name and location.",
        "Request bodies as a schema tree for each media type, including Swagger 2.0 body and formData parameters. Responses are listed by status code with their schemas.",
        "Messages when the version field is missing, the spec has no paths, or a reference points to nothing.",
      ],
    },
    privacySection,
    limitsSection,
  ],
  faq: {
    heading: "Questions",
    entries: [
      { question: "Is my spec uploaded?", answer: "Not when you paste text or open a file: the page reads it in your browser. If you load a spec from an address and the site blocks your browser, Gostman's stateless function fetches it for you without storing it. Open in Gostman converts a pasted spec on the same kind of stateless function, and it does not store the spec either." },
      { question: "Does it support Swagger 2.0?", answer: `Yes. Swagger 2.0 and OpenAPI ${OPENAPI_3_LIST} are read. For 2.0, body and formData parameters are shown as the request body, and the servers come from schemes, host and basePath.` },
      { question: "Can I send requests from the spec?", answer: "Not on this page. Click Open in Gostman to get the operations as saved requests in the Gostman web app, then fill in the values and send them. Copy as curl on each operation gives you a command to run yourself." },
      { question: "Why do some addresses fail to load in the browser?", answer: "A browser only lets a page read another site's file when that site allows it. If it does not, the page asks Gostman's stateless function to fetch the file and says so. That fetch cannot reach private or internal addresses." },
      { question: "Are references to other files followed?", answer: "No. Only references that start with # are followed. A reference to another file or address is shown as an unresolved link. Merge the files into one spec first if you need them all." },
    ],
  },
  related: ["tools/curl-converter", "tools/har-viewer", "tools/http-header-inspector", "tools/jwt-decoder"],
}

export const openapiFamily = {
  title: "OpenAPI",
  blurb: "Browse an OpenAPI or Swagger spec and open its operations in Gostman.",
  pages: [page],
}
